# Fiscal layer + Hidden Cost Score — owner: Aryan (Person A)

Branch: `feat/fiscal`

## Question
Which areas earn too little to pay for the infrastructure they need?

## Run it
```bash
cd pipelines/fiscal
python fetch_osm.py      # roads, buildings, informal areas from OSM (~7 min first time, then cached)
python fiscal_layer.py   # → data/out/layer_fiscal.json (+ data/interim/fiscal/fiscal_by_hex.csv)
python score.py          # → data/out/hidden_cost_score.json  (optional: --weights fiscal=2,dig=1,transit=1)
```

## How it works
- **Roads**: OSM drivable network (714 km) → lane-km per hex (default lanes by class when untagged)
  × upkeep ₹/lane-km/yr by class (`config.py`).
- **Property tax**: OSM building footprint × floors × 0.75 carpet factor × Ready Reckoner rate of the
  nearest locality (`property_rates.csv`) × use multiplier × effective tax rate.
- **Score** = percentile of *property tax earned per lane-km of road* (lower earnings → higher score).
  Why not "tax vs road upkeep"? Every hex's tax covers its roads alone ~8–10×, because property tax pays for all
  BMC services. Tax per lane-km is the standard fiscal-productivity comparison and ranks areas fairly.
- **Hidden Cost Score** (`score.py`): re-ranks each layer to 0–100, takes a weighted mean (equal by default),
  and lists each layer's top reason, biggest contributor first. `stub_layers` shows which inputs are still fake.

## ⚠️ Known problems (fix before quoting numbers)
1. **OSM building coverage is patchy.** Only ~10–15% of each hex has buildings mapped, versus 30–50% in reality,
   and score correlates −0.52 with coverage. So part of the "low earnings" signal is just missing map data.
   Fix: replace OSM buildings with **Google Open Buildings v3** or **Microsoft Global ML Building Footprints**
   (both cover Mumbai). For floor area, **GHSL GHS-BUILT-V** (building volume, 100 m) is an option.
2. **Ready Reckoner rates are placeholders** (`property_rates.csv`, status `placeholder`). Replace them with
   IGR Maharashtra 2025-26 values per zone.
3. **Tax rates are placeholders** (`EFFECTIVE_TAX_RATE`). Flats ≤ 500 sq ft are exempt from general tax
   in Mumbai, which isn't modelled yet. It would lower yield in dense low-income areas.
4. **No informal-settlement polygons in OSM.** Datameet / SRA slum data would let us mark untaxed floor area.
5. Upkeep ₹/lane-km is derived from reported concretisation contract values. Find a citable figure.

## Tasks
- [x] lane-km per hex (osmnx)
- [x] upkeep ₹/lane-km (derived, needs citation)
- [x] tax-yield proxy pipeline (placeholder rates)
- [x] fiscal score + reasons → `layer_fiscal.json`
- [x] combined Hidden Cost Score + reasons → `hidden_cost_score.json`
- [ ] Better building footprints (problem 1)
- [ ] Real Ready Reckoner rates (problem 2) and BMC tax rates (problem 3)
- [ ] Rerun `score.py` once `feat/transit` and `feat/digonce` are merged into `main`
