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
| Building footprints | Google Open Buildings v3 (CC BY 4.0 / ODbL) | [sites.research.google/open-buildings](https://sites.research.google/open-buildings/) |

## Still open
- [ ] Switch calibration to FY26 once L ward's FY26 figure is published.
- [ ] Ready Reckoner: values are from secondary sites (ranges); 6 localities are estimates. Spot-check on the IGR portal.
- [ ] L ward slum share: no figure found; it uses the K/E and H/E average (~70%).
- [ ] Effective tax rates and the 10% exemption share are derived assumptions, not BMC-published rates.
- [ ] Slum-cluster data is from 2017 and its licence isn't stated: credit it, don't redistribute.
- [ ] Rerun `score.py` once `feat/transit` and `feat/digonce` are merged into `main`.
