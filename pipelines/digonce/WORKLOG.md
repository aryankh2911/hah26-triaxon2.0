# Worklog: background feature pass (stopped early at the user's request)

Stopped mid-task when the user said "just show me the design ideas, do not integrate anything as of now".
Nothing is committed. The repo is in a working state: `python analyze.py`, `python validate.py` (OK, 79 hexes),
`npm run typecheck` and `npm run build` in `studio/` all pass.

## Files changed or created

### Studio (UI)
| File | Change |
|---|---|
| `studio/src/StreetLab.tsx` | **New.** Replaces the X-ray dialog. Three view buttons: **From above** (top-down plan of the clash road: one lane per utility, trenches open as hatched strips and turn into patches on a week slider, positions along the road come from the permits' real OSM segments), **Cut-through** (2D section with pipes at depth and open cuts), **3D orbit** (the old 3D scene). Play/pause, As planned / Merged toggle, stats for times cut, re-laying paid and days dug. Also shows spare-duct and known-lines notes when the data carries them (currently only partly, see below). |
| `studio/src/XRay.tsx` | Default export replaced by `OrbitView` (the same 3D scene, now embedded in the Street lab) and `ORBIT_STEP`. |
| `studio/src/App.tsx` | Opens `StreetLab` instead of `XRay`. |
| `studio/src/Panels.tsx` | Receipt button text: "See it in X-ray" became "Open the street lab". |
| `studio/src/data.ts` | Optional types: `Cluster.spare_ducts`, `Summary.ledger_by_cluster`, `contractors`, `flood_spots`, `exam_window`. |
| `studio/src/styles.css` | `.lab-*` classes for the Street lab, using the existing theme tokens. `.xray` grid column changed to `minmax(0, 1fr)` so the stage can't overflow. |

### Pipeline
| File | Change |
|---|---|
| `config.py` | New settings: spare ducts (2 ducts, ₹450/m, an assumption), flood-spot file, 150 m drain buffer, May watch window, board-exam window 8 Feb – 18 Mar 2027 (HSC from 8 Feb, SSC from 15 Feb; end dates vary by source, so the widest is kept), simulated contractor overrun factors, 7-day late grace, two new sources. |
| `simulate_permits.py` | Completed digs get a simulated `actual_end` drawn from their contractor's typical overrun. This uses the random seed only after everything else is generated, so earlier permits are unchanged. `CONTRACTORS` now comes from `config.CONTRACTOR_OVERRUN`, in the same order. |
| `analyze.py` | New helpers: an **as-built ledger** of known lines from completed digs, flood spots, overlap, and future telecom/power digs. Per-permit additions: `known_lines`; **strike risk** now flags known lines a dig would reach (this replaces the old "gas main laid last season" rule); `drain_risk` (open in May within 150 m of a flood spot); `exam_clash` (schools within 200 m during the exam window); `spare_duct` (future telecom/power digs on the same segments and ₹ saved); `late` and `overrun_d`. Clusters gain `spare_ducts`. `clusters()` now takes all permits. `actual_end` is written as an ISO date. |
| `ref/flood_spots.json` | **New.** 5 waterlogging spots in L and K/E named in news reports (Saki Naka, Marol Naka, J B Nagar, LBS Road Kurla, Bail Bazar), with approximate points snapped from cached OSM names, a precision note and a source URL each. Not an official BMC list. |

### Outputs regenerated
`data/out/layer_digonce.json` and `data/out/digonce/*`.

## Numbers after this pass
- **Headline numbers:** unchanged. 157 digs, 22 clusters, ₹27.7 cr savings, 61 likely open on 31 May.
- **Strike-risk digs:** 23 → **26** (now based on the as-built ledger).
- **New per-dig flags (this season):**
  - drain risk: **9**
  - exam-season clash: **16**
  - spare-duct opportunity: **40**
  - known lines underneath: **22**
- **Clusters with spare-duct savings:** **1** of 22. Telecom and power digs rarely repeat on the same segments in only two simulated seasons.

## Not done (stopped)
- Surfacing the new fields:
  - `summary.json` has no KPIs or `ledger_by_cluster` yet.
  - `roads.geojson` has no known lines, flood-spot or school fields yet.
  - There are no reasons for drain or exam clashes, and the permit check and Monsoon watch don't show them.
- The Street lab's spare-duct and known-lines notes only appear when the data has them: the cluster spare-duct note works for that 1 cluster; the ledger note never shows yet.
- Contractor track-record stats: the per-dig `late` flag exists, but there is no per-contractor summary or UI.
- Tree roots: skipped. Overpass refused the count, and checking OSM tree data in these wards needs another try.
- **"Ask Dig Once" chatbot:** not started (no server, no SDK dependency added).
- Not checked in a browser. Only typecheck, build and validate were run.
