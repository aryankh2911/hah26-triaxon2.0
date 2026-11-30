"""What-if: redevelop every slum cluster in a hex under SRA. How much property tax does that add?

The trap: rehab flats are 300 sq ft, which falls under the ≤500 sq ft property-tax exemption, so they pay ₹0.
All new tax comes from the developer's free-sale flats. Under DCPR 2034 Reg 33(10) the incentive FSI for sale is
40-70% of the rehab FSI, depending on the land-rate to construction-cost ratio.

  rehab floor area  = today's informal floor area (same families rehoused)   → tax ₹0
  sale floor area   = rehab area × incentive share (low 0.40 / mid 0.55 / high 0.70)
  new tax           = sale floor area × this hex's calibrated formal tax per m²

Inputs: data/interim/fiscal/fiscal_by_hex.csv (fiscal_layer.py), data/out/invisible_bill.json (bill.py)
Output: data/out/whatif_redevelop.json
Run:    .venv/Scripts/python pipelines/fiscal/whatif_redevelop.py
"""
import json

import pandas as pd

import config as C

INCENTIVE_SHARE = {"low": 0.40, "mid": 0.55, "high": 0.70}
SOURCE = ("Rehab tenements 300 sq ft (exempt under the ≤500 sq ft rule); sale incentive FSI 40-70% of rehab FSI "
          "(DCPR 2034 Reg 33(10)). Tax per m² from this hex's calibrated formal floor space.")


def main():
    df = pd.read_csv(C.INTERIM / "fiscal_by_hex.csv", index_col="h3_id")
    bill = json.loads((C.OUT / "invisible_bill.json").read_text(encoding="utf-8"))
    formal = (df.carpet_m2 - df.informal_m2).clip(lower=1)
    tax_per_m2 = df.tax_inr / formal

    out = {}
    for hid, r in df.iterrows():
        shortfall = next(i["inr_per_year"] for i in bill[hid]["items"] if i["key"] == "fiscal")
        gains = {k: round(r.informal_m2 * s * tax_per_m2[hid]) for k, s in INCENTIVE_SHARE.items()}
        closes = round(min(gains["mid"] / shortfall, 1.0), 3) if shortfall else None
        if r.informal_m2 < 1:
            headline = "No informal housing here, so nothing to redevelop."
        else:
            headline = (f"Redeveloping {r.informal_m2 / 1e4:.1f} ha of informal floor space: rehab flats add ₹0 "
                        f"(300 sq ft, tax-exempt); the developer's sale flats add ≈₹{gains['mid'] / 1e7:.2f} cr/yr")
            if shortfall:
                headline += f", closing {closes:.0%} of this hex's fiscal shortfall"
        out[hid] = {
            "informal_floor_m2": int(r.informal_m2),
            "rehab_tax_inr_per_year": 0,
            "sale_tax_inr_per_year": gains,
            "fiscal_shortfall_inr_per_year": shortfall,
            "shortfall_closed_share_mid": closes,
            "headline": headline,
            "source": SOURCE,
        }
    (C.OUT / "whatif_redevelop.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")

    with_slums = {k: v for k, v in out.items() if v["informal_floor_m2"] > 0}
    gain = sum(v["sale_tax_inr_per_year"]["mid"] for v in with_slums.values())
    short = sum(v["fiscal_shortfall_inr_per_year"] for v in with_slums.values())
    print(f"hexes with informal floor space: {len(with_slums)} of {len(out)}")
    print(f"redevelop all: +₹{gain / 1e7:,.0f} cr/yr (range ₹{sum(v['sale_tax_inr_per_year']['low'] for v in with_slums.values()) / 1e7:,.0f}-"
          f"{sum(v['sale_tax_inr_per_year']['high'] for v in with_slums.values()) / 1e7:,.0f} cr) "
          f"vs ₹{short / 1e7:,.0f} cr/yr shortfall in those hexes; rehab flats contribute ₹0")
    top = max(with_slums.items(), key=lambda kv: kv[1]["informal_floor_m2"])
    print("largest slum hex:", top[1]["headline"])


if __name__ == "__main__":
    main()
