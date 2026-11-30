# Expanding The Invisible Bill: feasibility of seven new areas

Checked 30 Nov 2026 against the files on `main` and the public sources our pipelines already use. Nothing was generated for the new areas: no hexagons, routes, tax values, permits or scores. Nothing here changes an existing output or the scoring formula.

## Summary
| Area | BMC ward | Geography | Transit | Money | Disruption | Add reliably? |
|---|---|---|---|---|---|---|
| Malvani / Malad West | P/N | ✅ Boundary in Datameet; 67 hexes | ✅ Rail (Malad), Metro 2A + 7 (4 stations), 307 bus stops | 🟡 Census slum share ✅, BMC tax actuals FY22–24 ✅, **FY25 ❌**, Ready Reckoner rates ❌ | 🟡 Roads, schools, shops from OSM ✅; Malad subway flooding (news) ✅; **real permits ❌** | **Yes, once FY25 tax + RR rates are sourced** |
| Charkop / Kandivali West | R/S | ✅ 28 hexes | ✅ Rail (Kandivli), Metro 2A (4), 222 bus stops | 🟡 Same gaps as P/N | 🟡 Same as P/N; no flood spots found yet | Yes, after money gaps; small ward |
| Govandi / Deonar | M/E | ✅ 47 hexes (Govandi, Deonar and Mankhurd are **one** ward) | ✅ Harbour rail (Govandi, Mankhurd), Metro 2B Phase 1 (3), 171 bus stops | 🟡 Same gaps; lowest per-capita tax in Mumbai (₹929, Praja) | 🟡 Maharashtra Nagar subway, Baiganwadi, Rafiq Nagar flooding (news) ✅; **real permits ❌** | **Yes: the strongest story** |
| Mankhurd | M/E | Same ward as Govandi | Same | Same | Same | Comes with M/E |
| Bhandup / Kanjurmarg | S | ✅ 46 hexes; **only new ward that borders our current three (K/E, L)** | ✅ Central rail (Bhandup, Kanjur Marg, Nahur, Vikhroli), 322 bus stops; no Metro yet | 🟡 Same gaps | 🟡 LBS Marg Bhandup cave-in (Jul 2026), Vikhroli ROB flooding (news) ✅; **real permits ❌** | **Yes: contiguous with today's map** |
| Mulund | T | ✅ 62 hexes (includes forest) | ✅ Rail (Mulund), 265 bus stops; no Metro | 🟡 Same gaps; lowest slum share of the set (25%) | 🟡 LBS Marg Mulund waterlogging (news); **real permits ❌** | Yes, after money gaps |
| Borivali | R/C | ✅ 72 hexes (much of it national park) | ✅ Rail (Borivali), Metro 2A + 7 (6), 269 bus stops | 🟡 Same gaps | 🟡 No flood spots found yet; **real permits ❌** | Possible; many hexes have almost no people |

✅ available · 🟡 partly available · ❌ missing

## What exists, layer by layer

**Geography (shared, Aryan).** `scripts/extract_demo_wards.py` cuts wards out of Datameet's `BMC_Wards.geojson`, which has all 24 wards, including all six new ones. Hexagons come from the real ward polygons with H3 at resolution 8 (counts above). Today's `areas.geojson` has only the 79 hexes of K/E, H/E and L.
*Missing:* the new ward codes added to `DEMO_WARDS`, then `build_areas.py` re-run. Population is the next row.

**Money (Aryan).** `pipelines/fiscal/config.py` needs three numbers per ward:
- **Population:** `WARD_POPULATION` comes from MCGM civic demographics. I couldn't load that page here to confirm the new wards are on it. Census 2011 totals are available for every ward.
- **Slum share:** `WARD_SLUM_SHARE` is in MCGM's Census 2011 FAQ for **all 24 wards**: P/N 708,247 of 941,366; R/S 414,395 of 691,229; R/C 172,849 of 562,162; M/E 685,994 of 807,720; S 408,442 of 743,783; T 85,560 of 341,463. The same table has **L: 758,108 of 902,225**, which the config currently marks as "no figure found".
- **Tax collection:** `WARD_TAX_COLLECTION_CR` is FY 2024-25 collections, published only for K/E, H/E and L. BMC budget actuals for **FY 2021-22 to 2023-24 exist for every ward** (Praja's ward-wise budget report). FY24 figures are much lower than FY25 (e.g. K/E ₹318 cr vs ₹568.56 cr), so mixing years would distort the comparison.

*Missing:* FY25 collections for the new wards (or a team decision to recalibrate all nine wards on FY24 actuals), and Ready Reckoner rates for new localities. `property_rates.csv` covers only K/E, H/E and L. Building footprints (Google Open Buildings), roads (OSM) and slum clusters (SRA/Datameet) are city-wide already.

**People's time (Vedansh; transit pipeline).** All three timetable feeds have stops inside every new ward. I counted stops from the same GTFS files `fetch_feeds.py` downloads.

*Missing:*
- **Travel times for the new hexes.** Re-run `travel_time.py` with `DEMO_BBOX` widened.
- **Job sites near the new areas.** All 20 in `job_sites.csv` are in the island city, Andheri, BKC or Powai. Without, for example, hospitals and industrial estates in Malad, Kandivali, Mulund and Bhandup, northern areas would only be measured against far-away jobs.
- **Real headways for Metro 2A, 2B and 7.** They are still draft numbers from `service_bands.csv` (already true today).

**Disruption (Ayush).** Real permit data doesn't exist publicly for **any** ward, including today's three. The current layer is simulated permits on real roads, clearly flagged. Following the "no fake roadwork permits" rule, I won't generate permits for new wards unless the team decides otherwise.

*Available, real:*
- OSM roads, shops, schools, clinics and bus stops
- mapped trunk pipelines and Metro alignments
- live air quality (Open-Meteo)
- waterlogging spots from news reports: Malad subway (Dindoshi); Maharashtra Nagar subway (Mankhurd); Baiganwadi and Rafiq Nagar (Govandi); LBS Marg Bhandup; Vikhroli ROB; LBS Marg Mulund
- road-works tender lists on the BMC portal, as used for L ward's AE-138

*Missing:* real permits (for every ward), official flood-spot lists, and tender road lists for the new wards.

## Recommendation: add these three first
1. **S (Bhandup / Kanjurmarg):** the only new ward touching K/E and L, so the map stays one continuous area. Four rail stations, the most bus stops, real flooding history on LBS Marg.
2. **M/E (Govandi, Deonar and Mankhurd):** two of the requested areas in one ward. It's the poorest ward in Mumbai by per-capita property tax and 85% slum population, with Harbour line plus Metro 2B. All three costs are likely to be at their sharpest here.
3. **P/N (Malvani / Malad West):** the best Metro coverage of the northern wards (2A and 7), a large population (9.4 lakh in 2011), 75% slum, and a known flooding subway. It later links up with R/S, R/C and T.

T (Mulund) is the natural fourth: it touches S and gives a contrast with a much lower slum share.

## One common format (proposal)
- Keep the contract in `CLAUDE.md`: H3 resolution 8, `h3_id`, `ward`, one `layer_*.json` per cost.
- **New rule: a hex a layer has no real data for gets `"score": null` and `metrics.no_data: true`**, never 0. Zero means "no hidden cost", and that would be false. Vedansh's map already draws `null` as "No data". The combined score should skip `null` layers, not count them as 0 (Aryan's call; this does not change the formula).
- `areas.geojson` stays the single list of hexes, rebuilt once from the agreed wards; every layer writes exactly those ids.
- Each ward added is recorded in the ward table in `CLAUDE.md` with its sources, so no layer silently covers fewer wards than the map.

## Order of work
1. Agree the wards (S, M/E, P/N first) and the `null` rule.
2. Aryan: extend `DEMO_WARDS`, rebuild `areas.geojson`, source FY25 tax and RR rates (or agree to recalibrate on FY24 actuals).
3. Vedansh: widen `DEMO_BBOX`, add northern and eastern job sites, re-run transit.
4. Ayush: run dig-once on the new hexes. Every new hex shows "no data" until the team decides on permits; then gather flood spots and tender road lists.
5. Each on our own branch, PRs reviewed by the other two, then merge.

## Sources
- [Datameet BMC_Wards.geojson](https://github.com/datameet/Municipal_Spatial_Data/blob/master/Mumbai/BMC_Wards.geojson)
- [MCGM Census 2011 FAQ (ward slum population)](https://portal.mcgm.gov.in/irj/go/km/docs/documents/MCGM%20Department%20List/Public%20Health%20Department/Docs/Census%20FAQ%20%26%20Answer.pdf)
- [Praja: Report on Ward-wise Budget in Mumbai 2025 (Table 3)](https://praja.org/praja_docs/praja_downloads/Report%20on%20Wardwise%20Budget%20in%20Mumbai%202025.pdf)
- GTFS feeds: [suburban rail](https://github.com/TracksideTransport/Mumbai-Suburban-Rail-GTFS), [metro](https://github.com/TracksideTransport/Mumbai-Metro-GTFS), [BEST bus](https://github.com/croyla/mumbai-gtfs)
- Flooding reports:
  - [Maharashtra Nagar subway, Mankhurd](https://www.freepressjournal.in/mumbai/mumbai-monsoon-preparedness-bmc-plans-14-crore-mini-pumping-station-to-tackle-chronic-flooding-at-maharashtra-nagar-subway-in-mankhurd)
  - [Govandi desilting](https://www.freepressjournal.in/mumbai/govandi-residents-flag-delayed-desilting-ahead-of-monsoon-warn-of-flood-health-risks)
  - [LBS Marg Bhandup cave-in](https://www.freepressjournal.in/mumbai/mumbai-monsoon-mayhem-massive-road-cave-in-opens-giant-crater-on-lbs-marg-in-bhandup-amid-heavy-rain-traffic-disrupted-video)
  - [Vikhroli ROB](https://www.freepressjournal.in/mumbai/bmc-inspects-vikhroli-rob-after-flooding-plans-additional-drainage-and-lateral-inlets-to-prevent-waterlogging)
  - [Malad subway](https://www.freepressjournal.in/mumbai/mumbai-rains-heavy-overnight-showers-lash-city-waterlogging-reported-in-andheri-malad-mulund-traffic-hit-at-subways-briefly-videos)
