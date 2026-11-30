# Dig-once layer: review of the plan, gaps and what to add

Reviewed 2026-11-30 against `pipelines/digonce/README.md`, issue #3, `CLAUDE.md`, `scripts/make_stubs.py` and the stub `data/out/layer_digonce.json` (79 hexes: K/E 34, L 25, H/E 20). Nothing has been built yet; the folder is a task list.

## 1. Verdict
**Score as written: 5/10.** The question is good: Mumbai really does dig the same road again and again. But the plan as written would produce a score that is mostly random-number output, and it ignores three systems that already exist in Mumbai, which a judge from the city will raise in the first question.

## 2. Each task, scored (1–5)
| Task | Clear | Real data | Judge impact | 24h-feasible | Avg | Main problem |
|---|---|---|---|---|---|---|
| OSM road segments for 3 wards | 5 | 5 | 2 | 5 | **4.3** | Fine. Share the download with Aryan (fiscal uses the same edges). |
| Simulated permits (6 agencies, random dates) | 4 | **1** | 2 | 5 | 3.0 | Random segment and date means clusters are an artefact of the RNG. See gap G2. |
| Overlap rule ≤50 m, ≤90 days | 4 | 2 | 3 | 5 | 3.5 | Thresholds have no source. Make them sliders in the what-if. |
| Monsoon rule (1 Jun–30 Sep) | 4 | 2 | 4 | 5 | 3.8 | Real BMC rules are stricter and different. See G4. |
| Savings model (₹/m, closure days) | 2 | 3 | 5 | 3 | 3.3 | No numbers yet. Real BMC figures exist. See G5. Can overclaim (G6). |
| Score = percentile of (₹ + days) | 3 | 3 | 3 | 5 | 3.5 | Adds rupees to days. Many hexes have 0 digs, so percentiles tie. See G7. |
| What-if: merge cluster → new score | 4 | 3 | **5** | 4 | **4.0** | This is the demo's hero moment. Under-specified. |
| What-if: add 5am bus → workers reached | 2 | 3 | 3 | **2** | 2.5 | Needs a transit re-route, which lives in Vedansh's pipeline. Precompute it or cut it. |
| Slides | 1 | – | 5 | 4 | 3.3 | No outline or demo script exists yet. |

## 3. Gaps (ordered by how much they hurt)
**G1. The plan ignores what Mumbai already has.** Have a one-line answer ready for each:
- **BMC Comprehensive Trench Policy (May 2023).** Utilities already submit **annual digging plans**, and BMC adds **7% extra reinstatement charges if the plan comes in October or later**. Reinstatement rates are set from the Unified Schedule of Rates 2023 (USoR-2023), with higher charges for roads still in their defect-liability period.
- **BMC road-concretisation dashboard (live since 4 Sep 2025, roads.mcgm.gov.in/publicdashboard).** It lists concretisation roads by ward with contractor and engineer. It does not cover utility digs. A minister has asked BMC to add a complaint option and to map sewer, water and electricity works before approving road projects.
- **DoT "Call Before u Dig" (CBuD, March 2023).** It notifies asset owners so digging doesn't damage their lines. It prevents damage; it does not merge schedules.

**Positioning to use on stage:** *The plans already exist, in separate files. Nobody checks them against each other before signing a permit. We do that check, and we show who pays when it doesn't happen.* This answers "isn't this the BMC dashboard?" before it is asked.

**G2. Random permits make the results meaningless.** If segments and dates are uniform random, overlap counts depend only on the number of permits and the window size, so the map shows noise. Seed realistic patterns instead, still flagged `"simulated": true`:
- **BMC concretisation roads:** take the real road list for K/E, H/E and L from the dashboard. These are the "road concreted then re-dug" cases.
- **MGL PNG expansion:** BMC allowed MGL 24×7 trenching, and the trench-refilling budget nearly doubled to ₹583 cr because of PNG.
- **Metro corridors:** along the real Metro 7A, 2B and 3 alignments in K/E, H/E and L.
- **Water and sewer replacements:** on main trunk roads (LBS Marg, Andheri–Kurla Rd).
- **Calendar:** follow the real seasonal rhythm. Digs pile up from October to May, then there is a rush before the 31 May cutoff.

**G3. The README's own best signal has no task.** The stub reasons include "road concreted then re-dug", but no task detects it. This is the most outrageous and most quotable waste in Mumbai: BMC has issued a year-long no-dig order on new concrete roads. Add the rule: *dig on a road concreted fewer than N months ago*.

**G4. The monsoon rule is too simple.**
- In 2025 BMC stopped new excavation from 22 Feb so concretisation could finish by **31 May**.
- There is a separate **air-pollution trenching ban** (imposed 30 Dec, being lifted only in cleaner-air zones).
- Utility trenching is permitted in non-monsoon months only.

Model three flags: *crosses 31 May*, *likely to overrun past 31 May* (start date + typical duration + overrun), and *in a poor-AQI zone*. In 2025, **531 roads were still dug up ahead of the monsoon**. "Will it finish before the rain?" is a stronger question than "does the window cross June?"

**G5. The savings model has no numbers yet, but real ones exist.**
- **Reinstatement, from the 2023 draft trench policy (mid-day):** ₹7,011 per running metre on asphalt or footpath, versus ₹32,091 per metre on CC (concrete) roads.
- **Trench-refilling contract:** BMC sought to raise it from ₹243.5 cr to ₹583 cr (FPJ).

Use the per-metre rates × trench length, applied once instead of k times. Mark these as 2023 draft figures.

**G6. Merging can be physically impossible, so the savings can be overclaimed.** Gas, power and water lines need separation clearances and different depths. A shared trench is not always allowed. Add a small **compatibility matrix** (for example, telecom + power are OK; gas + HT power need a separate duct or a wider trench) and show savings as a **range** (shared reinstatement only, up to a fully shared trench).

**G7. The scoring maths needs fixing.**
- (₹ + days) mixes units. Percentile-rank each separately, then take a weighted mean.
- Many of the 79 hexes will have 0 digs. Give those a score of 0 explicitly, instead of tied percentiles.
- Clusters run along roads that cross hexes. Allocate a cluster to hexes by **trench-length share**, or the savings get counted twice when totalled.

**G8. The contract is drifting.** The README adds a `clusters` key per hex, but `CLAUDE.md` doesn't mention it. The combined score file calls this layer `dig`, while the file is called `layer_digonce`. Add `clusters` to `CLAUDE.md` through a small PR now, before Vedansh builds the panel.

**G9. There is no ground truth.** Nothing anchors the simulated data to reality. Add 2–3 **real case cards** from the demo wards:
- **L ward:** a 1,200 mm water main damaged by bridge piling at Kurla; supply hit across L ward including Sakinaka.
- **K/E + H/E:** Metro 7A pipeline diversion work caused a multi-day water cut in G-North, K-East and H-East. Check the date before using it.
- **L ward:** the July 2026 Sakinaka open-manhole death. No barricades; BMC suspended 4 officials; the Bombay HC got involved.

These show the problem is real, even though our permits are not.

**G10. The plan counts only money and days, never people.** The question is "Which roadworks clash?", but the cost of a clash falls on pedestrians, shops, patients and the water supply. Section 5 covers this.

## 4. Repetitive and generic points
| Point | Where it repeats | Fix |
|---|---|---|
| "Say it's simulated" | CLAUDE.md, README Rules, stub metrics | Keep the metric flag plus one map badge. Drop the rest from task lists. |
| Checklist | README **and** issue #3, two sources of truth | `progress_report.py` reads the **issue**. Tick there; turn the README into "approach and sources". |
| "cite sources" | Repeated with no actual sources | Replace with the figures in G5. |
| "Dig once" as the idea | It's a well-known global policy (US Dig Once, India's CBuD) | The novelty has to be *Mumbai-specific*: concretisation re-digs, the 31 May cliff, AQI bans, who pays. |
| Stub reasons | "3 digs on the same road within 60 days" | Real reasons need a name, a number and a consequence: *"LBS Marg (Kurla): MGL, Adani and BMC water dig within 71 days on a road concreted in Mar 2025. ₹38 L of reinstatement paid three times, 3,100 people detoured daily."* |

## 5. Grassroots problems the plan doesn't target yet (proposed additions)
Ranked by **impact ÷ effort** for the remaining hours. Everything uses data already available: OSM POIs, `areas.geojson` population, the transit output, and Open-Meteo. Mark each **Yes** (do it), **Maybe** (if time allows) or **Skip**.

| # | Feature | Grassroots problem | How (24h-sized) | Effort | Do? |
|---|---|---|---|---|---|
| **F1** | **Permit conflict check ("Before you sign")** | Nobody checks a new dig against other agencies' plans and recent concretisation | Planner drops a new dig on a road → instant verdict: clashes, re-dig of a new road, monsoon or AQI flags, a "merge with X" suggestion and ₹ saved. This becomes the what-if hero. | M | **Yes** (core) |
| **F2** | **Who pays: the people count** | Footpath closures hit walkers, schoolchildren, the elderly and wheelchair users; detours are invisible | Per dig: population in buffer, schools, hospitals and bus stops within 200 m (OSM), footpath-closed flag, **detour metres** from an osmnx shortest path with and without the segment | M | **Yes** |
| **F3** | **Livelihood loss** | Shops and hawkers on a dug stretch lose footfall for weeks; nobody counts it | OSM `shop=*` / `amenity=*` along the segment × closure days = **shop-days lost**; merging reduces this | S | **Yes** |
| **F4** | **Utility strike risk** | Digs burst water mains (Kurla 1,200 mm, Metro 7A) and cut fibre; whole wards lose water | Flag digs within X m of known trunk mains or major roads; "notify via CBuD" checklist; **households at risk of water cut** | S | **Yes** |
| **F5** | **Monsoon-readiness forecast** | Roads left open into the rain: waterlogged trenches, potholes, mosquito breeding | For each dig: P(still open on 31 May) from start date, duration and overrun; ward list of "won't make it" roads | S | **Yes** |
| F6 | **Open-trench watch / who owns this hole** | Unbarricaded trenches and manholes kill (Sakinaka 2026); trenches left open past their window | Each dig has a deadline; overdue = red. Card shows agency, contractor and ward officer to escalate to (the BMC dashboard does this only for concretisation). Stretch: citizen photo report via QR. | S | Maybe |
| F7 | **Aftercare: trench settlement into potholes** | Reinstated trenches sink, and the utility doesn't pay for the pothole | Flag roads dug in the last 6–12 months for post-monsoon inspection; "bill-back" amount to the digging agency | S | Maybe |
| F8 | **Dust/AQI-aware scheduling** | Digging in poor-AQI zones (BMC already bans it) worsens asthma near schools | Open-Meteo Air Quality (free PM10) per ward; suggest a window | S | Maybe |
| F9 | **Emergency access** | A dig on the only access road to a hospital or fire station | Count hospitals whose shortest path from the main road uses the segment | M | Skip unless F2 is done early |
| F10 | **Resident notice (Marathi/Hindi/English)** | Residents learn about a dig when the JCB arrives | Auto-generated notice: what, who, until when, whom to call. LLM optional; a template is fine. | S | Skip (polish) |

**Recommended scope:** F1 + F2 + F3 + F4 + F5. The demo line becomes *"This dig costs ₹X three times, closes 140 shops for 41 days, sends 3,100 people on a 700 m detour, sits 30 m from a 1,200 mm main, and has a 70% chance of still being open when the monsoon hits. Merge it, and here's what changes."*

## 6. Revised task list (proposed for issue #3)
1. OSM segments for K/E, H/E and L, plus POIs (schools, hospitals, shops, bus stops) and trunk roads. Shared cache with Aryan.
2. Realistic simulated permits (G2), with a seed and `simulated: true`. Real concretisation road list if the dashboard can be scraped.
3. Rules: overlap (slider defaults 50 m / 90 d), re-dig within N months of concretisation, crosses 31 May, overrun risk, AQI zone, utility strike risk.
4. Savings model with the G5 figures, the compatibility matrix and ranges.
5. People model: population, POIs, detour metres, shop-days.
6. Hex score (G7 maths), reasons with name + number + consequence, and `clusters` (contract PR first).
7. What-if (F1): the conflict check and merge → recomputed hex score. The JS logic works on the precomputed JSON, so no server is needed.
8. 2–3 real case cards (G9). Slides plus a 90-second dig-once demo script.

## Sources
- [BMC Comprehensive Trench Policy Guidelines, 18 May 2023](https://portal.mcgm.gov.in/irj/go/km/docs/documents/MCGM%20Department%20List/Public%20Relation%20Officer/Press%20Release/Comprehensive%20Trench%20Policy%20Guidelines%20dtd.18.05.2023.pdf)
- [mid-day: draft trench charges ₹7,011/m vs ₹32,091/m](https://midday-re.vercel.app/mumbai/mumbai-news/article/mumbai-digging-roads-for-utility-could-cost-a-bomb-23288914)
- [FPJ: BMC seeks ₹618 cr for trench refilling, new repeat-digging policy](https://www.freepressjournal.in/mumbai/mumbai-roads-bmc-seeks-618-crore-for-trench-refilling-plans-new-policy-to-curb-repeated-road-digging)
- [FPJ: BMC halts new digging, 31 May deadline](https://www.freepressjournal.in/mumbai/mumbai-bmc-halts-new-road-digging-until-ongoing-works-are-completed-sets-may-31-deadline)
- [FPJ: no digging of concrete roads for a year](https://www.freepressjournal.in/amp/mumbai/mumbai-news-bmc-disallows-any-digging-of-concrete-roads-for-a-year)
- [FPJ: 531 roads still dug up ahead of monsoon](https://www.freepressjournal.in/amp/mumbai/mumbai-road-works-bmc-completes-56-of-concretisation-project-531-roads-still-dug-up-ahead-of-monsoon)
- [FPJ: trenching ban may lift in cleaner-air zones](https://www.freepressjournal.in/mumbai/mumbai-bmc-may-lift-road-trenching-ban-in-cleaner-air-zones-restrictions-to-stay-in-pollution-hotspots)
- [FPJ: BMC launches road concretisation dashboard](https://www.freepressjournal.in/mumbai/mumbai-news-bmc-launches-real-time-road-concretisation-dashboard-for-citizens)
- [Business Standard: make the road works dashboard citizen-centric](https://www.business-standard.com/india-news/bmc-told-to-make-road-works-dashboard-citizen-centric-in-mumbai-125092401220_1.html)
- [FPJ: complaint option for utility damage on BMC dashboard](https://www.freepressjournal.in/amp/mumbai/mumbai-news-citizens-to-get-direct-complaint-option-on-bmc-dashboard-for-roadwork-utility-damages-says-minister-ashish-shelar-video)
- [DoT Call Before u Dig](https://eservices.dot.gov.in/call-before-u-dig)
- [DoT CBuD overview deck](https://www.eservices.dot.gov.in/sites/default/files/circular-notifications/cbud-ppt-updated.pdf)
- [FPJ: 1,200 mm main damaged during Kurla bridge work, L ward hit](https://www.freepressjournal.in/mumbai/1200-mm-water-main-line-damaged-during-bridge-work-in-kurla-water-supply-hit-in-l-ward-areas-including-sakinaka)
- [FPJ: Metro 7A water cut, Andheri/Vile Parle](https://www.freepressjournal.in/mumbai/mumbai-water-cut-till-4-pm-in-parts-of-andheri-vile-parle-as-metro-7a-work-continues)
- [FPJ: Sakinaka manhole death, FIR](https://www.freepressjournal.in/mumbai/mumbai-manhole-death-police-register-fir-against-contractor-workers-after-55-year-old-dies-in-sakinaka)
- [FPJ: Bombay HC on open-manhole deaths](https://www.freepressjournal.in/mumbai/human-life-is-precious-bombay-hc-raps-bmc-over-open-manhole-deaths-seeks-action-taken-report)
- [Outlook: 8,000+ pothole complaints, trench depressions](https://www.outlookindia.com/national/mumbai-records-8000-pothole-complaints-despite-rs-17000-crore-road-project)
- [FPJ: Coastal Road pit, mosquito breeding](https://www.freepressjournal.in/mumbai/mumbai-news-bmc-begins-refilling-stalled-coastal-road-pit-behind-tata-garden-after-mosquito-breeding-alert)
- [ThePrint: concretisation has turned Mumbai into rubble](https://theprint.in/india/governance/bmcs-road-concretisation-project-has-turned-mumbai-into-a-maze-of-rubble-why-its-going-south/2495926)
