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

NAMES = {"K/E": "K-East · Andheri East", "H/E": "H-East · Bandra East / Santacruz East", "L": "L · Kurla"}
REPORTS = C.ROOT / "reports"


def load(name):
    p = C.OUT / name
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else {}


def cr(n):
    return "—" if n is None else f"₹{n / 1e7:,.1f} cr"


def main():
    score, bill, fiscal, transit = load("hidden_cost_score.json"), load("invisible_bill.json"), load("layer_fiscal.json"), load("layer_transit.json")
    redevelop = load("whatif_redevelop.json")
    areas = {f["properties"]["h3_id"]: f["properties"] for f in load("areas.geojson").get("features", [])}
    stub = sorted({s for v in score.values() for s in v.get("stub_layers", [])})
    REPORTS.mkdir(exist_ok=True)

    for ward, name in NAMES.items():
        ids = [h for h, a in areas.items() if a["ward"] == ward]
        if not ids:
            continue
        line = lambda k: sum(next(i["inr_per_year"] or 0 for i in bill[h]["items"] if i["key"] == k) for h in ids)
        total = sum(bill[h]["total_inr_per_year"] or 0 for h in ids)
        pop = sum(areas[h]["population"] for h in ids)
        cut = sum(transit[h]["metrics"].get("late_auto_only_sites", 0) for h in ids) / (20 * len(ids))
        worst = sorted(ids, key=lambda h: -score[h]["total"])[:5]
        gain = sum(redevelop[h]["sale_tax_inr_per_year"]["mid"] for h in ids) if redevelop else None
        fiscal_line, night_line = line("fiscal"), line("transit")
        action = ("Night transit first: a 00:30 feeder bus from the worst hexagons to the nearest rail station"
                  if night_line > fiscal_line else
                  "Tax base first: start property-tax recovery and redevelopment where tax per lane-km is lowest")

        md = [f"# Ward report card: {name}", "",
              f"*The Invisible Bill · generated {date.today().isoformat()} from the team's pipeline outputs*", "",
              f"**Invisible bill: {cr(total)} a year**, about ₹{total / pop:,.0f} per resident, for "
              f"{pop:,} residents across {len(ids)} hexagons.", "",
              "| Line item | ₹ per year | Status |", "|---|---|---|",
              f"| 💰 Fiscal shortfall | {cr(fiscal_line)} | calibrated to BMC FY2024-25 ward collection |",
              f"| 🚧 Repeat digging | {cr(line('dig'))} | {'SAMPLE data' if 'dig' in stub else 'real'} |",
              f"| ⏱️ Night commute | {cr(night_line)} | assumes 3% night-shift share (range 1–5%) |", "",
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
        md += ["## Suggested first action", "", f"{action}.", "",
               "## Data notes", "",
               "- Fiscal: Google Open Buildings footprints, Ready Reckoner ranges, SRA slum clusters, calibrated to BMC ward collections.",
               "- Transit: community GTFS feeds (suburban rail, Metro, BEST), routed at 05:00, 11:00 and 00:30.",
               "- Population: MCGM ward totals split by Census 2011 slum share over informal vs formal floor area.",
               f"- Still sample: {', '.join(stub) or 'nothing'}."]
        out = REPORTS / f"ward_{ward.replace('/', '-')}.md"
        out.write_text("\n".join(md) + "\n", encoding="utf-8")
        print(f"wrote {out.relative_to(C.ROOT)}  ({cr(total)}/yr, {len(ids)} hexes)")


if __name__ == "__main__":
    main()
