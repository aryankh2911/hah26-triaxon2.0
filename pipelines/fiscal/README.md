# Fiscal layer + Hidden Cost Score — owner: Aryan (Person A)

Branch: `feat/fiscal`

## Question
Which areas earn too little to pay for the infrastructure they need?

## Run it
```bash
cd pipelines/fiscal
python fetch_osm.py              # roads, OSM buildings/tags (~7 min first time, then cached)
python fetch_open_buildings.py   # Google Open Buildings footprints (~0.9 GB download, resumes after drops; keeps ~113k)
python fetch_slums.py            # SRA slum-cluster polygons (via Datameet community digitisation)
python fiscal_layer.py           # → data/out/layer_fiscal.json (+ data/interim/fiscal/fiscal_by_hex.csv)
python ../../scripts/build_areas.py   # → shared data/out/areas.geojson with real population
python score.py                  # → data/out/hidden_cost_score.json  (optional: --weights fiscal=2,dig=1,transit=1)
python robustness.py             # adds "robustness" (2,000 random weightings) to hidden_cost_score.json
python bill.py                   # → data/out/invisible_bill.json (₹ per year, itemised)
python whatif_redevelop.py       # → data/out/whatif_redevelop.json (redevelopment what-if)
python report_cards.py           # → reports/ward_*.md (one-page brief per ward)
```

## How it works
1. **Roads**: OSM drivable network (714 km) → lane-km per hex (default lanes by class when untagged)
   × upkeep ₹/lane-km/yr by class.
2. **Buildings**: Google Open Buildings v3 footprints (98.6k in the wards; 19–31% built-up coverage).
   OSM adds building type and floors where they overlap. Otherwise floors are guessed from footprint size.
3. **Informal housing**: buildings inside SRA slum clusters (11% of H/E, 11% of K/E, 23% of L by land area)
   are untaxed → 24% of floor area overall.
4. **Property tax** = floor area × 0.75 carpet factor × Ready Reckoner rate of the nearest locality × use multiplier
   × effective rate × (1 − 10% for the ≤500 sq ft exemption on residential).
5. **Calibration**: each ward's modelled total is scaled to BMC's actual FY2024-25 collection (the latest year published
   for all three wards). Actual ÷ modelled: **0.54 (K/E), 0.69 (H/E), 0.41 (L)**. Kurla collects far less than its property
   values imply, which reflects informal housing, exemptions and ₹364 cr of unpaid dues.
6. **Population** (shared `areas.geojson`): ward totals from MCGM (K/E 861,762, H/E 582,857, L 943,703) split
   by Census 2011 slum share (~70%). Slum residents are spread over informal floor area, the rest over formal
   residential floor area. Result: 2.4M people, 2.5k–112k per hex. Check: median tax per resident ₹6,046/yr vs a city
   average of ≈₹6,100 (₹7,610 cr ÷ ~12.4M). Kontur Population was rejected: it saturates at ~31k per hex in Mumbai.
7. **Score** = percentile of *property tax earned per lane-km of road* (lower → higher score). The score is now
   independent of mapping completeness (correlation 0.07, was −0.52 with OSM-only buildings).
8. **Hidden Cost Score** (`score.py`): re-ranks each layer to 0–100, takes a weighted mean (equal by default), and lists
   each layer's top reason, biggest contributor first. `stub_layers` shows which inputs are still fake.

## Extras
- **Invisible Bill** (`bill.py`): ₹/yr per hex = fiscal shortfall (vs area-median tax per lane-km) + repeat digging
  (from dig-once) + night commute (auto fares + time at ₹65/h, the Zone I minimum wage ≈₹524/day ÷ 8 h).
  Three wards: fiscal ₹266 cr + night commute ≈₹193 cr (₹64–321 cr at a 1–5% night-shift share; no published
  figure exists, so 3% is an assumption) + digging (sample).
- **Robustness** (`robustness.py`): the worst hex stays in the worst quarter under 100% of 2,000 random weightings,
  even with the stub dig-once layer excluded. Five hexes stay there under ≥90% of real-layer weightings.
- **Redevelopment trap** (`whatif_redevelop.py`): rehab flats are 300 sq ft and exempt (≤500 sq ft), so they add ₹0.
  Only the developer's sale flats (40–70% of rehab FSI, DCPR 2034 Reg 33(10)) add tax: ≈₹178 cr/yr (₹129–226 cr)
  if all informal housing were redeveloped, against a ₹266 cr shortfall.
- **Ward report cards** (`report_cards.py` → `reports/`): one-page brief per ward with the bill, five worst hexes,
  robustness, the redevelopment what-if and a suggested first action.

## Expansion to six wards (S, M/E, P/N added)
- Grid: 239 hexes (S 46, M/E 47, P/N 67 + the original 79, unchanged IDs). The ward list is the same as PR #16.
- **S (Bhandup / Kanjurmarg):** calibrated to its own published FY25 collection, ₹330.80 cr (model × 0.80).
- **M/E (Govandi / Mankhurd)** and **P/N (Malad / Malvani):** no ward figure is published, so they use the mean calibration
  factor of the published wards in the same zone (eastern: L, S; western: K/E, H/E). Check against BMC's FY25 zone
  totals: M/E ≈₹194 cr of the ₹627 cr eastern remainder; P/N ≈₹373 cr of the ₹1,951 cr western remainder. Both remainders
  are shared by other unpublished wards too.
- **Population:** Census 2011 totals and slum shares for the new wards (S 55%, M/E 85%, P/N 75%).
- **Ready Reckoner:** Ghar.tv zone midpoints (Bhandup, Govandi) and mumbaipropertyexchange.com (Malad W/E). Other
  localities are marked `estimate`. Buildings take the rates of localities in their own hexagon's ward.
- **`low_data` flag:** 72 hexes are mostly creek, mangrove, forest or dumping ground (<5% built up or <1 lane-km of road).
  Their score uses the usual formula but rests on very little, so the map should show them as "too little data".
- **Original 79 hexes:** ward totals, informal shares and populations are unchanged (one hex differs by a fresher OSM tag).
  Four border hexes gained or lost up to 8% of road length because the road network now continues into the new wards.
  Percentile scores shift because the comparison set grew; the formula is unchanged.
- **`bill.py`** now reports "not yet available" for a hexagon that another layer hasn't covered yet, instead of failing.
- **Not done here, on purpose:** the combined score, bill, what-if and report cards are regenerated only after all three
  layers cover the 239 hexes. The bill's fiscal shortfall is measured against the area median, so the original hexes'
  shortfalls will move then (six-ward total ≈₹370 cr/yr).
- **Correction (Kurla + rates):** Kurla now uses its Census 2011 slum share, **84%** (758,108 of 902,225), in place of the
  inferred ~70%. Every building takes the Ready Reckoner rate of the nearest locality **in its own ward** (previously the
  original wards could borrow a neighbour's rate, e.g. Kurla buildings near BKC priced at BKC's ₹2.9 L/m²). Ward totals
  still match BMC exactly.

## Nine wards (T, R/S, R/C added; same ward list as transit PR #16)
- Grid: **401 hexes**, 6.48 M people. Added Mulund (T, 62), Kandivali / Charkop (R/S, 28), Borivali (R/C, 72), from
  Census 2011 (slum shares 25%, 60%, 31%). OSM can be fetched from a mirror: `fetch_osm.py --overpass <url>`.
- **Calibration for unpublished wards (M/E, P/N, T, R/S, R/C) changed.** Averaging the published wards' factors
  over-assigned tax: our three western wards came to ₹1,142 cr of the ₹1,951 cr western remainder, leaving too little for
  Andheri W and Bandra W, which are among BMC's top wards. Each unpublished ward now gets the **zone remainder × its share of
  the zone's unpublished non-slum population** (Census 2011), so zone totals match BMC's FY25 figures exactly.

  | Ward | Zone-factor method | Remainder by non-slum population (used) |
  |---|---|---|
  | M/E | ₹198 cr | **₹77 cr** |
  | P/N | ₹369 cr | **₹223 cr** |
  | R/S | ₹358 cr | **₹265 cr** |
  | R/C | ₹414 cr | **₹372 cr** |
  | T | ₹157 cr | **₹161 cr** |

  Both are estimates. The remainder split assumes equal tax per formal resident across the zone's unpublished wards; richer
  ones (H/W, K/W, N, M/W) likely pay more, so our wards may still be on the high side.
- **`low_data`:** 175 of 401 hexes (much of Mulund and Borivali is Sanjay Gandhi National Park).
- **Earlier hexes:** M/E and P/N values move because of the calibration change. The original three wards move ≤5% in a few
  hexes (fresher OSM data and border roads). Malad hex populations shift by a median of 0.2% (max ±6%) as two hexes gained
  floor area; the ward total is unchanged.

## No-data rule (team rule from docs/expansion/FEASIBILITY.md)
- **Money:** a hex with no roads, no buildings, or essentially empty land (<2% built up and <1,000 residents) gets
  `"score": null` and `metrics.no_data: true` instead of a filled-in median. 135 of 401 hexes, holding 43k residents
  (Sanjay Gandhi National Park, creeks, mangroves). `low_data` still marks hexes with a little data (<5% built up or <1 lane-km).
- **Combined score (`score.py`):** scores every hex in `areas.geojson`. A layer that has no entry, `score: null` or
  `no_data` for a hex is **skipped there, not counted as 0**; the other layers' weights are rescaled to sum to 1.
  Each record lists `missing_layers`. The formula is otherwise unchanged.

## Road length per hex (fix)
- Roads are now **cut at hexagon edges**: each hex gets the lane-km that lies inside it. Before, a whole OSM segment went to
  the hex holding its midpoint, so hexes crossed by long simplified segments looked roadless or had inflated tax per
  lane-km (e.g. a Bhandup hex: 0.45 → 6.5 lane-km, ₹703L → ₹48L per lane-km). Median score shift 2 points.
- No-data hexes: 133. They carry one reason each: no public roads (62: park, creek, mangrove), essentially empty land (53),
  no buildings (11), or only private/service roads on a campus or restricted site such as IIT Bombay or BARC (7). Those
  roads aren't BMC-maintained, so they're left out of a tax-per-BMC-road measure.

## Findings (calibrated, still estimates)
- L ward (Kurla) earns least per lane-km: median score 76 vs 48 (K/E) and 27 (H/E).
- Kurla collects only 0.41× of what its property values imply (K/E 0.54×, H/E 0.69×).
- Worst hex: ≈76% informal floor space, earns 0.3× the area median per lane-km, and roads alone cost ≈34% of its tax.
- Worst hex by tax per resident: ≈₹386/yr for ~99k people (0.1× the area median).
- Best hexes (BKC-type commercial): earn 5–6× the median; roads cost ~2% of tax.

## Sources
| Figure | Value | Source |
|---|---|---|
| Ward collections FY25 (used) | K/E ₹568.56 cr, H/E ₹526.64 cr, L ₹260.62 cr | [Mumbai Property Exchange](https://www.mumbaipropertyexchange.com/news-and-articles/bmc-considers-property-tax-hike-as-collection-soars-in-fy-2024-25/1477) |
| Ward collections FY26 (no L figure) | K/E ₹719.23 cr, H/E ₹577.78 cr (city ₹7,610.90 cr) | [TechStory, citing BMC](https://techstory.in/brihanmumbai-municipal-corporation-crosses-%E2%82%B97610-cr-in-fy26-property-tax-collection/) |
| L ward unpaid dues | ₹364.52 cr | [Free Press Journal](https://www.freepressjournal.in/mumbai/mumbai-bmc-imposes-property-tax-on-commercial-units-in-slum-areas-opposition-slams-move-amid-5000-crore-in-unpaid-dues) |
| Road concretisation | ₹6,080 cr for 397 km (incl. GST) ≈ ₹15.3 cr/km | [Free Press Journal](https://www.freepressjournal.in/amp/mumbai/mumbai-bmcs-ambitious-400-km-road-concretisation-program) |
| ≤500 sq ft exemption | ~14.98 lakh units, ~₹400 cr/yr loss | [Free Press Journal](https://www.freepressjournal.in/mumbai/bmc-clears-proposal-to-raise-property-tax-exemption-limit-to-700-sq-ft) |
| Ready Reckoner ranges | Andheri E ₹1.14–2.44 L/m², Bandra E ₹1.11–2.90 L/m², Kurla ₹0.90–1.20 L/m² | [Bajaj Finserv](https://www.bajajfinservmarkets.in/resources/stamp-duty/ready-reckoner-rate), [Ghar.tv](https://www.ghar.tv/blog/mumbai-rrr-2025-26-official-ready-reckoner-rates-for-all-zones-property-buyers-guide/artid4638) |
| Slum clusters | SRA map digitised by Datameet community (2017) | [nishadhka/Municipal_Spatial_Data](https://github.com/nishadhka/Municipal_Spatial_Data/tree/master/Mumbai) |
| Ward population | K/E 861,762, H/E 582,857, L 943,703 | [MCGM civic demographics](https://mcgm.gov.in/irj/portal/anonymous/qlCivicDemographics) |
| Slum share (Census 2011) | K/E 572,818 of 823,885; H/E 388,923 of 557,239 | [MCGM Census FAQ](https://portal.mcgm.gov.in/irj/go/km/docs/documents/MCGM%20Department%20List/Public%20Health%20Department/Docs/Census%20FAQ%20%26%20Answer.pdf) |
| Value of time | ₹65/h (≈₹524/day ÷ 8 h, Zone I unskilled, shops & establishments, Jan 2025) | [Zimyo](https://www.zimyo.com/resources/guides/minimum-wages/maharashtra) |
| SRA rehab size / sale incentive | 300 sq ft; incentive FSI 40–70% of rehab | [DCPR 2034 Reg 33](https://mhada.gov.in/sites/default/files/DCPR_2034_Regulation_33_5-p_dtd_26-6-2023.pdf), [Housing.com](https://housing.com/news/sra-slum-rehabilitation-authority/) |
| Building footprints | Google Open Buildings v3 (CC BY 4.0 / ODbL) | [sites.research.google/open-buildings](https://sites.research.google/open-buildings/) |

## Still open
- [ ] Switch calibration to FY26 once L ward's FY26 figure is published.
- [ ] Ready Reckoner: values are from secondary sites (ranges); 6 localities are estimates. Spot-check on the IGR portal.
- [ ] L ward slum share: no figure found; it uses the K/E and H/E average (~70%).
- [ ] Effective tax rates and the 10% exemption share are derived assumptions, not BMC-published rates.
- [ ] Slum-cluster data is from 2017 and its licence isn't stated: credit it, don't redistribute.
- [ ] Rerun `score.py` once `feat/transit` and `feat/digonce` are merged into `main`.
