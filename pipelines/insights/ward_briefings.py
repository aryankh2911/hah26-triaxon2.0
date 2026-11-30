"""AI ward briefings: short plain-English summaries of each ward, written by Claude strictly from that ward's facts.

Three steps, so every sentence stays traceable to the data:
  1. facts     compute each ward's facts from data/out (transit, typologies, network, fiscal, areas)
               → data/interim/insights/ward_facts.json
  2. generate  send each ward's facts to Claude (structured JSON output) and collect the briefing
     or
     import    take briefings written elsewhere (e.g. in an assisted session) from a JSON file {ward: [paragraphs]}
  3. verify    every number in a briefing must appear in that ward's facts (or be a fixed analysis constant
               such as 00:30, 3 hours, 1.2 km); briefings that fail are rejected, never published
               → data/out/ward_briefings.json

Run:
  .venv/Scripts/python pipelines/insights/ward_briefings.py facts
  .venv/Scripts/python pipelines/insights/ward_briefings.py generate           # needs Anthropic credentials
  .venv/Scripts/python pipelines/insights/ward_briefings.py import briefings.json --by "Claude (assisted session)"
"""
import json
import re
import sys
from collections import Counter
from datetime import date
from pathlib import Path

import geopandas as gpd
import h3
from shapely.geometry import Point, shape

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data" / "out"
INTERIM = ROOT / "data" / "interim" / "insights"
WARDS_FILE = ROOT / "data" / "ref" / "demo_wards.geojson"
MODEL = "claude-opus-5-5"
# numbers that are analysis settings, not data: departure times, 3-hour window, 60-minute threshold, 1.2 km walk
CONSTANTS = {"3", "60", "1.2"}
# clock times allowed in text: the three departure times and the 00:00–01:00 departure window used for night service
TIMES = {"00:30", "05:00", "11:00", "00:00", "01:00"}


def load(name):
    p = OUT / name
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else None


def compute_facts() -> dict:
    wards = gpd.read_file(WARDS_FILE).to_crs(4326)
    polys = [(r.ward, r.label, r.geometry) for r in wards.itertuples()]

    def ward_of(lon, lat):
        p = Point(lon, lat)
        return next((w for w, _, g in polys if g.contains(p)), None)

    transit = load("layer_transit.json") or {}
    types = load("typologies.json") or {"clusters": [], "hexes": {}}
    fiscal = load("layer_fiscal.json") or {}
    digonce = load("layer_digonce.json") or {}
    areas = load("areas.geojson") or {"features": []}
    network = load("transit_network.geojson") or {"features": []}
    cname = {c["id"]: c["name"] for c in types["clusters"]}
    pop = {f["properties"]["h3_id"]: f["properties"].get("population") for f in areas["features"]}

    facts = {}
    for code, label, _ in polys:
        facts[code] = {"ward": code, "area": label, "hexes": 0, "no_stop_hexes": 0, "served_hexes": 0,
                       "night_trips": 0, "night_unreachable_trips": 0, "early_unreachable_trips": 0,
                       "fully_stranded_hexes": 0, "types": Counter(), "fiscal_scores": [], "tax_vs_median": [],
                       "population": 0, "population_hexes": 0, "dig_placeholder": False}
    for h, rec in transit.items():
        lat, lon = h3.cell_to_latlng(h)
        w = ward_of(lon, lat)
        if w is None:
            continue
        f = facts[w]; f["hexes"] += 1
        m = rec["metrics"]; sites = m.get("sites", {})
        if m.get("stops_within_walk", 1) == 0:
            f["no_stop_hexes"] += 1
            continue
        f["served_hexes"] += 1
        un = sum(s.get("min_0030") is None for s in sites.values())
        f["night_trips"] += len(sites); f["night_unreachable_trips"] += un
        f["early_unreachable_trips"] += sum(s.get("min_0500") is None for s in sites.values())
        if sites and un == len(sites):
            f["fully_stranded_hexes"] += 1
        t = types["hexes"].get(h)
        if t is not None:
            f["types"][cname[t["cluster"]]] += 1
        fr = fiscal.get(h)
        if fr and fr.get("score") is not None:
            f["fiscal_scores"].append(fr["score"])
            v = fr["metrics"].get("tax_per_lane_km_vs_median")
            if isinstance(v, (int, float)):
                f["tax_vs_median"].append(v)
        if pop.get(h):
            f["population"] += pop[h]; f["population_hexes"] += 1
        if digonce.get(h, {}).get("metrics", {}).get("stub"):
            f["dig_placeholder"] = True

    # transit network inside each ward (segments/stations by midpoint)
    net = {code: {"bus_1100": 0, "bus_0030": 0, "stations": 0, "stations_open_0030": 0} for code, _, _ in polys}
    for feat in network["features"]:
        p = feat["properties"]
        if p["kind"] not in ("bus", "station"):
            continue
        g = shape(feat["geometry"]); c = g.centroid if p["kind"] == "bus" else g
        w = ward_of(c.x, c.y)
        if w is None:
            continue
        if p["kind"] == "bus":
            net[w]["bus_1100"] += p.get("dep_1100", 0) > 0
            net[w]["bus_0030"] += p.get("dep_0030", 0) > 0
        else:
            net[w]["stations"] += 1
            net[w]["stations_open_0030"] += p.get("dep_0030", 0) > 0

    out = {}
    for code, f in facts.items():
        if not f["hexes"]:
            continue
        top = f["types"].most_common()
        fs = sorted(f["fiscal_scores"])
        n = net[code]
        out[code] = {
            "ward": code,
            "area": f["area"],
            "hexes": f["hexes"],
            "served_hexes": f["served_hexes"],
            "no_stop_hexes": f["no_stop_hexes"],
            "night_unreachable_pct": round(100 * f["night_unreachable_trips"] / f["night_trips"]) if f["night_trips"] else None,
            "early_unreachable_trips": f["early_unreachable_trips"],
            "fully_stranded_hexes": f["fully_stranded_hexes"],
            "main_type": top[0][0] if top else None,
            "main_type_hexes": top[0][1] if top else 0,
            "type_counts": dict(top),
            "bus_segments_served_1100": n["bus_1100"],
            "bus_segments_served_0030": n["bus_0030"],
            "bus_night_share_pct": round(100 * n["bus_0030"] / n["bus_1100"]) if n["bus_1100"] else None,
            "stations": n["stations"],
            "stations_with_train_0030": n["stations_open_0030"],
            "money_hexes": len(fs),
            "money_median_score": fs[len(fs) // 2] if fs else None,
            "money_tax_vs_median_median": sorted(f["tax_vs_median"])[len(f["tax_vs_median"]) // 2] if f["tax_vs_median"] else None,
            "population": f["population"] or None,
            "disruption_data": "placeholder" if f["dig_placeholder"] else "none",
            "job_sites_total": 29,
        }
    return out


# ---------------------------------------------------------------- verification
NUM = re.compile(r"\d+(?:,\d{3})*(?:\.\d+)?")
TIME = re.compile(r"\b\d{2}:\d{2}\b")


def allowed_numbers(f: dict) -> set:
    vals = set(CONSTANTS)

    def add(v):
        if isinstance(v, bool) or v is None:
            return
        if isinstance(v, (int, float)):
            for s in {f"{v}", f"{int(round(v))}", f"{v:,.0f}" if v >= 1000 else f"{v}", f"{round(v, 1)}"}:
                vals.add(s.replace(",", ""))
        elif isinstance(v, dict):
            for x in v.values():
                add(x)
        elif isinstance(v, str):
            for m in NUM.findall(v):
                vals.add(m.replace(",", ""))
    for v in f.values():
        add(v)
    return vals


def verify(facts: dict, briefings: dict) -> list[str]:
    problems = []
    for ward, paras in briefings.items():
        if ward not in facts:
            problems.append(f"{ward}: no facts for this ward")
            continue
        ok = allowed_numbers(facts[ward])
        for p in paras:
            for t in TIME.findall(p):
                if t not in TIMES:
                    problems.append(f"{ward}: time '{t}' is not one of the analysed times")
            p = TIME.sub(" ", p)
            for m in NUM.findall(p):
                if m.replace(",", "") not in ok:
                    problems.append(f"{ward}: number '{m}' not in the ward's facts: …{p[max(0, p.find(m) - 40):p.find(m) + 40]}…")
    return problems


def write_out(facts: dict, briefings: dict, by: str):
    problems = verify(facts, briefings)
    if problems:
        print("REJECTED — numbers that are not in the facts:")
        print("\n".join("  " + x for x in problems))
        sys.exit(1)
    out = {
        "generated_by": by,
        "generated": date.today().isoformat(),
        "method": "Written only from each ward's facts (included below); every number checked against them.",
        "wards": {w: {"area": facts[w]["area"], "briefing": briefings[w], "facts": facts[w]} for w in briefings},
    }
    (OUT / "ward_briefings.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"wrote data/out/ward_briefings.json for {len(briefings)} wards (all numbers verified)")


# ---------------------------------------------------------------- generation via the Claude API
SYSTEM = (
    "You write two short paragraphs (each under 60 words) briefing a Mumbai municipal official on one BMC ward, "
    "for a project called The Invisible Bill. Use ONLY the facts provided; never add numbers, places or causes that "
    "are not in them. Every number you write must appear in the facts. Plain English, no jargon, no hype. "
    "Paragraph 1: the night-shift transit picture (night unreachable share, fully stranded hexagons, bus and train "
    "service at 00:30, the main neighbourhood type). Paragraph 2: what is known and not known about money and "
    "roadworks (say plainly when data is missing or placeholder), and one cautious next step for an official."
)
SCHEMA = {
    "type": "object",
    "properties": {"paragraphs": {"type": "array", "items": {"type": "string"}}},
    "required": ["paragraphs"],
    "additionalProperties": False,
}


def generate(facts: dict) -> dict:
    import anthropic  # only needed for this step

    client = anthropic.Anthropic()
    out = {}
    for ward, f in facts.items():
        response = client.beta.messages.create(
            model=MODEL,
            max_tokens=16000,
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
            system=SYSTEM,
            messages=[{"role": "user", "content": "Facts for one ward (JSON):\n" + json.dumps(f, ensure_ascii=False)}],
            output_config={"format": {"type": "json_schema", "schema": SCHEMA}},
        )
        if response.stop_reason == "refusal":
            print(f"{ward}: declined ({response.stop_details})"); continue
        text = next((b.text for b in response.content if b.type == "text"), "")
        out[ward] = json.loads(text)["paragraphs"]
        print(f"{ward}: ok")
    return out


def main():
    cmd = sys.argv[1] if len(sys.argv) > 1 else "facts"
    INTERIM.mkdir(parents=True, exist_ok=True)
    facts = compute_facts()
    (INTERIM / "ward_facts.json").write_text(json.dumps(facts, ensure_ascii=False, indent=1), encoding="utf-8")
    if cmd == "facts":
        print(json.dumps(facts, ensure_ascii=False, indent=1))
    elif cmd == "generate":
        write_out(facts, generate(facts), f"Claude ({MODEL}) via the Anthropic API")
    elif cmd == "import":
        briefings = json.loads(Path(sys.argv[2]).read_text(encoding="utf-8"))
        by = sys.argv[sys.argv.index("--by") + 1] if "--by" in sys.argv else "Claude"
        write_out(facts, briefings, by)
    else:
        sys.exit(__doc__)


if __name__ == "__main__":
    main()
