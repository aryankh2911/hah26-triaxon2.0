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

## Buildings
`python fetch_open_buildings.py` (one-time, ~0.9 GB download that resumes after drops; only the
~113k footprints inside the wards are kept) switches the layer to **Google Open Buildings v3**:
98.6k buildings, 19–31% built-up coverage. The score's correlation with mapping completeness fell from −0.52 (OSM)
to −0.11. OSM tags add building type and floors where they overlap. Otherwise floors are guessed from footprint size,
and footprints under 40 m² count as informal (untaxed).

## ⚠️ Known problems (fix before quoting numbers)
1. **Absolute tax is uncalibrated.** The model gives ≈₹40 cr/yr per hex; BMC's city total (~₹6,000 cr/yr)
   implies ~₹1 cr per hex. Rankings are fine because the score is a percentile, but ₹ figures aren't.
   **Fix: enter each ward's real collection in `WARD_TAX_COLLECTION_CR` (config.py)**. Reasons then quote ₹ again.
2. **Informal housing is underestimated** (2% of floor area). Google often merges dense slum roofs into large
   polygons. Datameet / SRA slum boundaries would fix this.
3. **Ready Reckoner rates are placeholders** (`property_rates.csv`, status `placeholder`). Replace them with
   IGR Maharashtra 2025-26 values per zone.
4. **Tax rates are placeholders** (`EFFECTIVE_TAX_RATE`). Flats ≤ 500 sq ft are exempt from general tax
   in Mumbai, which isn't modelled yet. It would lower yield in dense low-income areas.
5. **No informal-settlement polygons in OSM.** Datameet / SRA slum data would let us mark untaxed floor area.
6. Upkeep ₹/lane-km is derived from reported concretisation contract values. Find a citable figure.

## Tasks
- [x] lane-km per hex (osmnx)
- [x] upkeep ₹/lane-km (derived, needs citation)
- [x] tax-yield proxy pipeline (placeholder rates)
- [x] fiscal score + reasons → `layer_fiscal.json`
- [x] combined Hidden Cost Score + reasons → `hidden_cost_score.json`
- [x] Better building footprints (Google Open Buildings)
- [ ] Ward-wise BMC collections for calibration (problem 1)
- [ ] Real Ready Reckoner rates (problem 3) and BMC tax rates (problem 4)
- [ ] Rerun `score.py` once `feat/transit` and `feat/digonce` are merged into `main`
