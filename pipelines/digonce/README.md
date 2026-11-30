# Dig-once layer + What-if logic — owner: Ayush (Person B)

Branch: `feat/digonce`

## Question
Which roadworks clash and could be merged, ideally before the monsoon cutoff (31 May)?

## Run it
```bash
# from the repo root, with the venv from the main README active
python pipelines/digonce/fetch_osm.py          # once: OSM roads, walk network, POIs, pipelines, metro -> data/raw/digonce (cached)
cd pipelines/digonce
python simulate_permits.py                     # deterministic simulated permits on real roads -> data/interim/digonce
python analyze.py                              # clashes, savings, people, monsoon, scores -> data/out
python fetch_osm_expansion.py                  # once: OSM drive network + POIs for the six new wards (no walk network)
python tenders.py                              # real BMC road-works tenders -> ref/bmc_tender_roads.csv (617 roads)
python match_tenders.py                        # place tendered roads on OSM streets (confident matches only)
python real_signals.py                         # real per-hex signals -> metrics.real + reasons (scores untouched)
python validate.py                             # checks layer_digonce.json against the contract in CLAUDE.md

cd studio && npm install && npm run dev        # the dig-once section: http://localhost:5174 (add #app to skip the intro)
```
`fetch_osm.py` needs about 2 GB of free RAM for the walk network. Everything after it runs offline in under a minute.

## Outputs
| File | Who reads it | What |
|---|---|---|
| `data/out/layer_digonce.json` | web, combined score | Contract file: `score`, `metrics` (all `simulated: true`), `reasons`, plus `clusters` per hex (see below) |
| `data/out/digonce/permits.geojson` | studio | Every permit with its per-dig metrics |
| `data/out/digonce/clusters.json` | studio | Clash clusters, merged plans, hex shares, and all clash pairs (for re-clustering with the sliders) |
| `data/out/digonce/roads.geojson` | studio | Road segments for the "Before you sign" check (nearby permits, concreting date, pipeline distance, shops, residents) |
| `data/out/digonce/context.geojson` | studio | Metro lines, mapped pipelines, schools, hospitals, bus stops (OSM) |
| `data/out/digonce/summary.json` | studio | KPIs, live air quality, rates, sources |

| `data/out/digonce/signals.json` | web | Real per-hex signals for all 401 hexes (also in `metrics.real`) |
| `data/out/digonce/tender_roads.geojson` | web | Streets named in BMC tenders, placed on OSM |

## Real vs simulated vs no data
| | K/E, H/E, L (79 hexes) | M/E, S, P/N, T, R/S, R/C (322 hexes) |
|---|---|---|
| Score | From **simulated** permits on real roads (`simulated: true`) | **null** (`no_data: true`): permits aren't public |
| BMC tender roads (real) | ✅ W-421 (Aug 2022), E-322 (Jan 2024) | ✅ E-322 (M/E, S, T), W-414 (P/N); none found for R/S, R/C |
| Trunk pipelines, Metro works, schools on main roads (OSM, real) | ✅ | ✅ once `fetch_osm_expansion.py` has run for the ward, otherwise null |
| Waterlogging spots (news, approximate) | ✅ | ✅ where reported |

**Tenders.** BMC publishes road-works tenders with a ward-by-ward list of the roads to be rebuilt in cement concrete. They're the only public, road-level record of road works we found:
- [E-322](https://www.mcgm.gov.in/irj/go/km/docs/documents/Tenders/ETH/ETH_8000061452_E322%20LIST%20OF%20ROADS.pdf): Eastern Suburbs, Jan 2024
- [W-421](https://portal.mcgm.gov.in/irj/go/km/docs/documents/Tenders/ETH/ETH_7000021473_020922.pdf): H/E, H/W and K/E, Aug 2022
- [W-414](https://portal.mcgm.gov.in/irj/go/km/docs/documents/Tenders/ETH/ETH_7000026997_151222.pdf): K/W, P/S and P/N, Nov 2022

`match_tenders.py` keeps only exact or very close name matches inside the ward, with the same road number. It drops names shared by several separate streets. Most tender roads are small local lanes that OSM doesn't name, so many stay "not located" (listed in `ref/bmc_tender_roads_matched.csv`). Nothing is guessed.

`clusters` entry per hex (extension to the contract, as planned in this README): `[{ "id", "segment_ids", "agencies", "windows", "savings_inr", "closure_days_saved" }]`.

## What the layer measures
- **Clash:** two digs overlap along at least `max(80 m, 30% of the shorter dig)` within 50 m (slider: 100 m) and their windows are at most 90 days apart (slider: 30–180).
- **Re-dig of a new road:** a utility digs a road concreted less than 12 months earlier.
- **Monsoon odds:** P(trench still open on 31 May) from planned dates and a lognormal overrun (median 1.35×, σ 0.4).
- **People:** residents within 250 m (from `areas.geojson`; placeholder population until the fiscal layer writes real numbers), shops within 30 m × days (shop-days), schools, hospitals and clinics within 200 m, bus stops on the stretch, walking detour from the OSM walk network.
- **Strike risk:** dig within 40 m of an OSM-mapped trunk water pipeline (the Tansa main runs through L ward), or a deep dig crossing a gas main laid last season.
- **Air:** days above India's 24-hour PM10 limit (100 µg/m³) in the last 30 days, per ward, from Open-Meteo.
- **Aftercare:** trenches refilled in the last 12 months get flagged for post-monsoon settlement inspection.
- **Score per hex** = 0.4 × percentile(money wasted) + 0.3 × percentile(shop-days and people-days) + 0.3 × percentile(monsoon-open metres + re-dug metres + strike and overdue digs). Hexes with no digs score 0.

## Assumptions and sources (every number lives in `config.py`)
| Assumption | Value | Source |
|---|---|---|
| Reinstatement per running metre | CC road ₹32,091 · asphalt/footpath ₹7,011 | BMC draft trench policy 2023 ([mid-day](https://midday-re.vercel.app/mumbai/mumbai-news/article/mumbai-digging-roads-for-utility-could-cost-a-bomb-23288914)); policy: [BMC Comprehensive Trench Policy 2023](https://portal.mcgm.gov.in/irj/go/km/docs/documents/MCGM%20Department%20List/Public%20Relation%20Officer/Press%20Release/Comprehensive%20Trench%20Policy%20Guidelines%20dtd.18.05.2023.pdf) |
| Excavation per metre (upper bound only) | ₹2,500 | **Assumption**, about 35% of the asphalt reinstatement rate |
| Monsoon cutoff / new-dig freeze | 31 May / 22 Feb | [FPJ: BMC halts new digging, 31 May deadline](https://www.freepressjournal.in/mumbai/mumbai-bmc-halts-new-road-digging-until-ongoing-works-are-completed-sets-may-31-deadline) |
| No digging new concrete for 12 months | 12 months | [FPJ](https://www.freepressjournal.in/amp/mumbai/mumbai-news-bmc-disallows-any-digging-of-concrete-roads-for-a-year) |
| Overruns are normal | median 1.35× | **Assumption** informed by [531 roads still dug up before the 2025 monsoon](https://www.freepressjournal.in/amp/mumbai/mumbai-road-works-bmc-completes-56-of-concretisation-project-531-roads-still-dug-up-ahead-of-monsoon) |
| MGL deemed approval, season to 30 June | all MGL permits `deemed` | [FPJ](https://www.freepressjournal.in/mumbai/bmc-grants-deemed-approval-for-mgl-pipelines-orders-24-hour-permit-processing-to-fast-track-png-expansion) |
| Volume calibration | ~80 km of trench per season in 3 wards | **Assumption** from BMC's ~₹583 cr city trench-refilling budget ([FPJ](https://www.freepressjournal.in/mumbai/mumbai-roads-bmc-seeks-618-crore-for-trench-refilling-plans-new-policy-to-curb-repeated-road-digging)) |
| Shared-trench compatibility | gas and HV power not in one trench, sewer too deep to share | **Assumption** (common joint-trench practice); see `COMPAT` |
| Merged dig duration | longest single dig × 1.15 | **Assumption** |
| Utility depths | telecom 0.6, gas 1.0, power 1.2, water 1.5, sewer 2.2, metro 2.5 m | **Assumption** (typical values) |
| Real L-ward road list | 5 roads matched in OSM | BMC tender AE-138 ([PDF](https://portal.mcgm.gov.in/irj/go/km/docs/documents/Tenders/ETH/ETH_7000025327_List%20of%20Roads.pdf)) |
| Roads, POIs, pipelines, metro | OpenStreetMap | © OpenStreetMap contributors (ODbL) |
| Air quality | Open-Meteo Air Quality API (CAMS model) | [open-meteo.com](https://open-meteo.com/en/docs/air-quality-api) |

## Rules
- Permits are simulated (seed 2026): say so on the map and in the slides. The roads, POIs, pipelines, metro lines and air data are real.
- Only overwrite your own output files. Stub: `python scripts/make_stubs.py --only digonce`.

## Tasks
- [x] Road segments: `osmnx` edges for the 3 wards (cached in `data/raw/digonce`; Aryan can reuse `drive.graphml`)
- [x] Simulated permits on real OSM roads (gas sweeps, metro corridors, Tansa main, concretisation history, BMC tender AE-138, pre-monsoon rush)
- [x] Overlap rule (50 m / 90 days, adjustable) and monsoon rules (cutoff, freeze, overrun odds)
- [x] Savings model with cited rates and a low/high range
- [x] Score per hex plus reasons that name a road, a number and a consequence
- [x] What-if: merge a cluster → new savings and hex scores; permit check ("Before you sign")
- [x] People, shops, strike risk, overdue trenches, aftercare, air, resident notices (EN/MR/HI)
- [ ] What-if: add a 5am bus → stranded workers reached (needs the transit output on `main`)
- [ ] Slides
