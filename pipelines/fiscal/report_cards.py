"""Ward report cards: a one-page Markdown brief per ward for planners (and a backup for the slides).

Reads every data/out file and writes reports/ward_<code>.md:
  headline bill, the three line items, five worst hexagons with reasons, robustness,
  the redevelopment what-if, and one suggested first action.
Run after score.py, robustness.py, bill.py and whatif_redevelop.py:
    .venv/Scripts/python pipelines/fiscal/report_cards.py
"""
import json
from datetime import date

import config as C

def ward_names():
    """Ward code → card title, read from the shared ward file, so new wards get a card automatically.
    "K-East (Andheri E)" → "K-East · Andheri East"."""
    import re
    g = json.loads(C.WARDS_FILE.read_text(encoding="utf-8"))
    names = {}
    for f in g["features"]:
        ward, label = f["properties"]["ward"], f["properties"].get("label") or f["properties"]["ward"]
        m = re.match(r"^(.*?)\s*\((.*)\)\s*$", label)
        head, place = (m.group(1), m.group(2)) if m else (ward, label)
        place = re.sub(r"\bE\b", "East", re.sub(r"\bW\b", "West", place))
        names[ward] = f"{head} · {place}"
    return dict(sorted(names.items()))
REPORTS = C.ROOT / "reports"


def load(name):
    p = C.OUT / name
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else {}


def cr(n):
    return "—" if n is None else f"₹{n / 1e7:,.1f} cr"


# Unpaid property tax by ward (₹ crore). Only L is published in our sources (Free Press Journal defaulters list).
WARD_UNPAID_DUES_CR = {"L": 364.52}
# Metro lines that serve each ward and stop around 23:00 (service_bands.csv / Metro GTFS), so a late extension
# would reach night workers. Suburban rail runs to about 01:00.
WARD_EARLY_CLOSING_METRO = {"K/E": ("Metro Line 7", "about 23:00"), "H/E": ("Metro Line 3 (Aqua)", "about 22:30"),
                            # last trains from the Metro GTFS (build_network.py): 2A ~23:00, 2B ~22:30. S has no Metro.
                            "P/N": ("Metro Line 2A", "about 23:00"), "M/E": ("Metro Line 2B", "about 22:30")}
NEAR_SITE_KM = 8  # shuttles only for big employers near the ward
INFORMAL_SHARE_FOR_SHOP_TAX = 0.20


def nearby_sites(ids):
    """Large job sites within NEAR_SITE_KM of the ward's centre → {name: km}."""
    import csv, math
    import h3
    pts = [h3.cell_to_latlng(h) for h in ids]
    lat, lon = sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)
    rows = csv.DictReader(open(C.ROOT / "pipelines" / "transit" / "job_sites.csv", encoding="utf-8"))
    out = {}
    for r in rows:
        if r.get("workers_hint") != "large":
            continue
        dy = (float(r["lat"]) - lat) * 110.54
        dx = (float(r["lon"]) - lon) * 111.32 * math.cos(math.radians(lat))
        km = math.hypot(dx, dy)
        if km <= NEAR_SITE_KM:
            out[r["name"]] = km
    return out


def tm(transit, h):
    """Transit metrics for a hex, or {} if the transit layer has no entry for it yet."""
    return ((transit or {}).get(h) or {}).get("metrics") or {}


def n_sites(transit, h):
    return len(tm(transit, h).get("sites") or {}) or 1


def dig_on_record(ward, ids):
    """Real public roadworks records for a ward (BMC tenders, waterlogging spots) from the dig-once layer."""
    dig = load("layer_digonce.json")
    real = [((dig.get(h) or {}).get("metrics") or {}).get("real") or {} for h in ids]
    real = [r for r in real if r]
    if not real:
        return ""
    named = max(int(r.get("tender_roads_named_in_ward") or 0) for r in real)
    tenders = sorted({t for r in real for t in (r.get("tenders") or [])})
    floods = sorted({r["flood_spot"] for r in real if r.get("flood_spot")})
    bits = ([f"{named} roads in BMC tender {', '.join(tenders)}"] if named else []) +            ([f"waterlogging at {'; '.join(floods)}"] if floods else [])
    return f"; on record: {'; '.join(bits)}" if bits else ""


def ward_solutions(ward, ids, bill, fiscal, transit, redevelop, areas, fiscal_line, night_line, stub):
    """Fixes tied to the costs measured in this ward. Each is included only if its problem shows up in the data."""
    out = []
    item = lambda h, k: next(i for i in bill[h]["items"] if i["key"] == k)

    # 💰 Fiscal shortfall
    if fiscal_line > 0:
        dues = WARD_UNPAID_DUES_CR.get(ward)
        if dues:
            out.append({"rank": dues * 1e7, "title": "Recover unpaid property tax",
                        "problem": f"💰 fiscal shortfall of {cr(fiscal_line)} a year",
                        "evidence": f"this ward has ₹{dues:,.2f} cr of unpaid property tax (one-time), equal to "
                                    f"{dues * 1e7 / fiscal_line:.1f} years of its shortfall",
                        "impact": f"a one-time ₹{dues:,.2f} cr from money already owed (no new policy needed); "
                                  f"stronger collection keeps the yearly {cr(fiscal_line)} gap from growing"})
        gain = sum(redevelop[h]["sale_tax_inr_per_year"]["mid"] for h in ids) if redevelop else 0
        if gain:
            lo = sum(redevelop[h]["sale_tax_inr_per_year"]["low"] for h in ids)
            hi = sum(redevelop[h]["sale_tax_inr_per_year"]["high"] for h in ids)
            top = max(ids, key=lambda h: redevelop[h]["informal_floor_m2"])
            out.append({"rank": gain, "title": "Redevelop with a bigger sale and commercial share",
                        "problem": "💰 informal housing pays little or no property tax",
                        "evidence": f"rehab flats are 300 sq ft and exempt, so they add ₹0; the most informal hexagon (`{top}`) has "
                                    f"{redevelop[top]['informal_floor_m2'] / 1e4:.0f} ha of informal floor space",
                        "impact": f"≈{cr(gain)} a year from developer sale flats (range {cr(lo)}–{cr(hi)}), "
                                  + (f"more than the whole {cr(fiscal_line)} shortfall" if gain >= fiscal_line else f"{gain / fiscal_line:.0%} of the shortfall")
                                  + "; more sale or commercial floor space raises this"})
        inf_m2 = sum(fiscal[h]["metrics"].get("informal_floor_share", 0) * fiscal[h]["metrics"].get("building_floor_area_m2", 0) for h in ids)
        all_m2 = sum(fiscal[h]["metrics"].get("building_floor_area_m2", 0) for h in ids)
        if all_m2 and inf_m2 / all_m2 >= INFORMAL_SHARE_FOR_SHOP_TAX:
            out.append({"rank": 0, "title": "Assess shops and workshops inside informal areas",
                        "problem": "💰 untaxed floor space in informal areas",
                        "evidence": f"{inf_m2 / all_m2:.0%} of this ward's floor space is informal; the ≤500 sq ft exemption covers homes, not businesses",
                        "impact": "not estimated (our data can't separate shops from homes inside slum clusters)"})

    # ⏱️ Night commute
    if night_line > 0:
        worst = sorted(ids, key=lambda h: -(item(h, "transit")["inr_per_year"] or 0))[:5]
        cost5 = sum(item(h, "transit")["inr_per_year"] or 0 for h in worst)
        workers5 = sum(round((item(h, "transit")["inr_per_year"] or 0) / max(bill[h]["per_night_worker_inr_per_year"], 1)) for h in worst)
        cut5 = round(sum(tm(transit, h).get("late_auto_only_sites", 0) for h in worst) / len(worst))
        sites5 = round(sum(n_sites(transit, h) for h in worst) / len(worst))
        out.append({"rank": cost5, "title": "00:30 feeder buses from the worst hexagons to the nearest late-running rail station",
                    "problem": f"⏱️ night commute cost of {cr(night_line)} a year",
                    "evidence": f"in the 5 costliest hexagons ({', '.join(f'`{h}`' for h in worst)}), an average of {cut5} of {sites5} job sites "
                                f"have no transit at 00:30, while suburban trains run until about 01:00",
                    "impact": f"{cr(cost5)} a year of night-commute cost for ≈{workers5:,} night-shift workers "
                              f"({cost5 / night_line:.0%} of the ward's night-commute line)"})
        metro = WARD_EARLY_CLOSING_METRO.get(ward)
        if metro:
            line_name, ends = metro
            out.append({"rank": 0, "title": f"Run {line_name} later at night",
                        "problem": "⏱️ the Metro stops well before the suburban trains",
                        "evidence": f"{line_name} serves this ward and its last trains run at {ends} in our timetable, against about 01:00 "
                                    f"for suburban trains, so trips at 00:30 fall back to buses, autos or long walks",
                        "impact": f"part of the {cr(night_line)} night-commute line; the exact share needs a timetable run with later service"})
        near = nearby_sites(ids)
        cut_by_site = {}
        for h in ids:
            for site, t in (tm(transit, h).get("sites") or {}).items():
                if t.get("min_0030") is None and site in near:
                    cut_by_site[site] = cut_by_site.get(site, 0) + 1
        if cut_by_site:
            site, n = max(cut_by_site.items(), key=lambda kv: kv[1])
            fares = [tm(transit, h)["sites"][site].get("auto_fare_0030_inr", 0) for h in ids
                     if (tm(transit, h).get("sites") or {}).get(site, {}).get("min_0030") is None]
            out.append({"rank": 0, "title": f"Night shuttle run with {site}",
                        "problem": "⏱️ night-shift staff can't reach a major nearby employer",
                        "evidence": f"{site} is {near[site]:.0f} km away, yet has no transit at 00:30 from {n} of this ward's {len(ids)} hexagons; "
                                    f"the auto costs ₹{min(fares)}–{max(fares)}",
                        "impact": f"the commute of that employer's night staff living in those {n} hexagons"})

    # 🚧 Repeat digging
    dig_line = sum(item(h, "dig")["inr_per_year"] or 0 for h in ids)
    if "dig" in stub:
        out.append({"rank": -1, "title": "One shared roadworks calendar, with digs finished before the monsoon ban",
                    "problem": "🚧 the same roads dug up by different agencies at different times",
                    "evidence": "pending: the dig-once layer is still sample data",
                    "impact": "₹ to be calculated once the real dig-once layer lands"})
    elif dig_line > 0:
        out.append({"rank": dig_line, "title": "Merge overlapping roadworks into one dig",
                    "problem": f"🚧 repeat digging worth {cr(dig_line)} a year",
                    "evidence": "overlapping roadwork clusters from the dig-once layer",
                    "impact": f"up to {cr(dig_line)} a year"})

    return sorted(out, key=lambda s: -s["rank"])  # stable: unquantified fixes (rank 0) keep their order


def main():
    score, bill, fiscal, transit = load("hidden_cost_score.json"), load("invisible_bill.json"), load("layer_fiscal.json"), load("layer_transit.json")
    redevelop = load("whatif_redevelop.json")
    areas = {f["properties"]["h3_id"]: f["properties"] for f in load("areas.geojson").get("features", [])}
    stub = sorted({s for v in score.values() for s in v.get("stub_layers", [])})
    REPORTS.mkdir(exist_ok=True)

    for ward, name in ward_names().items():
        ids = [h for h, a in areas.items() if a["ward"] == ward]
        if not ids:
            continue
        item = lambda h, k: next((i for i in (bill.get(h) or {}).get("items", []) if i["key"] == k), {})
        line = lambda k: sum(item(h, k).get("inr_per_year") or 0 for h in ids)
        have = lambda k: sum(1 for h in ids if item(h, k).get("inr_per_year") is not None)
        status = lambda k, ok: (f"not yet available for {len(ids) - have(k)} of {len(ids)} hexagons" if have(k) < len(ids) else ok)
        dig_ok = ("SAMPLE data" if "dig" in stub else
                  "simulated permits on real roads" if any(item(h, "dig").get("simulated") for h in ids) else "real")
        total = sum((bill.get(h) or {}).get("total_inr_per_year") or 0 for h in ids)
        complete = sum(1 for h in ids if (bill.get(h) or {}).get("complete"))
        pop = sum(areas[h]["population"] for h in ids)
        cut = sum(tm(transit, h).get("late_auto_only_sites", 0) for h in ids) / max(sum(n_sites(transit, h) for h in ids if tm(transit, h)), 1)
        worst = sorted((h for h in ids if (score.get(h) or {}).get("total") is not None), key=lambda h: -score[h]["total"])[:5]
        gain = sum(redevelop[h]["sale_tax_inr_per_year"]["mid"] for h in ids) if redevelop else None
        fiscal_line, night_line = line("fiscal"), line("transit")
        solutions = ward_solutions(ward, ids, bill, fiscal, transit, redevelop, areas, fiscal_line, night_line, stub)

        md = [f"# Ward report card: {name}", "",
              f"*The Invisible Bill · generated {date.today().isoformat()} from the team's pipeline outputs*", "",
              (f"**Invisible bill: {cr(total)} a year**, about ₹{total / pop:,.0f} per resident, for "
               f"{pop:,} residents across {len(ids)} hexagons." if complete == len(ids) else
               f"**Invisible bill so far: {cr(fiscal_line + line('dig') + night_line)} a year** from the line items available, "
               f"for {pop:,} residents across {len(ids)} hexagons. **Incomplete:** only {complete} of {len(ids)} hexagons "
               f"have all three line items yet, so the real total is higher."), "",
              "| Line item | ₹ per year | Status |", "|---|---|---|",
              f"| 💰 Fiscal shortfall | {cr(fiscal_line)} | {status('fiscal', 'calibrated to BMC FY2024-25 collections')} |",
              f"| 🚧 Repeat digging | {cr(line('dig'))} | {status('dig', dig_ok)}{dig_on_record(ward, ids)} |",
              f"| ⏱️ Night commute | {cr(night_line)} | {status('transit', 'assumes 3% night-shift share (range 1–5%)')} |", "",
              f"At 00:30, **{cut:.0%} of home-to-job trips** from this ward have no public transport within 3 hours.", "",
              "## Five worst hexagons", "",
              "| Hexagon | Score | Bill / yr | Stays in worst quarter* | Main reasons |", "|---|---|---|---|---|"]
        for h in worst:
            rob = score[h].get("robustness", {}).get("real_layers_only", {}).get("top_quartile_share")
            reasons = "; ".join(r for r in score[h]["reasons"] if "STUB" not in r)[:220]
            md.append(f"| `{h}` | {score[h]['total']} | {cr(bill[h]['total_inr_per_year'])} | "
                      f"{'—' if rob is None else f'{rob:.0%}'} | {reasons} |")
        md += ["", "*Share of 2,000 random weightings of the real layers under which the hexagon stays in the worst quarter.", ""]
        if gain is not None:
            md += ["## What if the informal housing is redeveloped?", "",
                   f"Rehab flats (300 sq ft) are exempt from property tax, so they add **₹0**. The developer's sale flats would add "
                   f"about **{cr(gain)} a year**, against a fiscal shortfall of {cr(fiscal_line)}.", ""]
        md += ["## Solutions", "",
               "Each fix answers a cost measured above, ranked by the ₹ of this ward's bill it addresses. "
               "\"Addresses\" is the cost the fix targets, not a guaranteed saving.", ""]
        for i, s in enumerate(solutions, 1):
            md += [f"### {i}. {s['title']}", "",
                   f"- **Problem it fixes:** {s['problem']}",
                   f"- **Evidence:** {s['evidence']}",
                   f"- **Addresses:** {s['impact']}", ""]
        md += ["## Data notes", "",
               "- Fiscal: Google Open Buildings footprints, Ready Reckoner ranges, SRA slum clusters, calibrated to BMC ward collections.",
               "- Transit: community GTFS feeds (suburban rail, Metro, BEST), routed at 05:00, 11:00 and 00:30.",
               "- Population: MCGM ward totals split by Census 2011 slum share over informal vs formal floor area.",
               f"- Still sample: {', '.join(stub) or 'nothing'}."]
        out = REPORTS / f"ward_{ward.replace('/', '-')}.md"
        out.write_text("\n".join(md) + "\n", encoding="utf-8")
        print(f"wrote {out.relative_to(C.ROOT)}  ({cr(total)}/yr, {len(ids)} hexes)")


if __name__ == "__main__":
    main()
