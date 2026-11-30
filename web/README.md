# Map frontend — owner: Vedansh (Person C)

Branch: `feat/web`

## Run it
```bash
cd web
npm install
npm run dev        # http://localhost:5173 (copies data/out → public/data first)
npm run build      # type-check + production build into web/dist
npm run preview    # serve the production build
```
`npm run sync-data` re-copies the contract files after a teammate updates `data/out/`. The app never writes to `data/`.

## Stack
React 19 + Vite + TypeScript, Tailwind CSS v4, MapLibre GL JS (CARTO Dark Matter basemap, falls back to a plain
canvas when offline), lucide-react icons. Hexagons are drawn straight from `areas.geojson`, so h3-js and deck.gl aren't needed.

## Input (read-only)
| File | Used for |
|---|---|
| `data/out/areas.geojson` | hexagon geometry, ward, population |
| `data/ref/demo_wards.geojson` | ward outlines and labels |
| `data/out/hidden_cost_score.json` | *All hidden costs* layer, breakdown bars, reasons |
| `data/out/layer_fiscal.json` | *Money* layer |
| `data/out/layer_digonce.json` | *Disruption* layer (shown as placeholder while `metrics.stub` is true) |
| `data/out/layer_transit.json` | *People's time* layer, per-site travel times at 05:00 / 11:00 / 00:30 |
| `pipelines/transit/job_sites.csv` | job-site markers and "near …" labels |

Any file can be missing: the app shows it as missing and keeps working.

## Layout of `src/`
```
data/        loading + validation of the contract files, geo helpers
transit/     per-departure-time accessibility, network stats, plain-English explanations
layers/      layer definitions, colour ramps, legends
simulation/  What-If interventions (pure functions) + engine interface
map/         MapLibre map, base style, colour tweening
components/  top bar, sidebar, inspector, What-If panel, overlays
demo/        LIVE DEMO sequence (cancellable, restores the UI afterwards)
```

## How the transit map is coloured
For the selected departure time, each hex is coloured by **job sites reachable by public transport within 60 minutes**
(out of 20): good 16–20, moderate 12–15, poor 8–11, severe 0–7. The team's transit `score` (a composite across all
times) is shown unchanged in the inspector. "Unreachable" means no transit within the pipeline's 3-hour window.
All headline numbers (27% unreachable at 00:30, 16/20 in Andheri East, 1.3× slower at 05:00) are computed from the
file at runtime, so they update when the pipeline is re-run.

## What-If simulation
A **demonstration model**, labelled as such in the UI: each intervention is a stated rule applied to the real
per-site travel times (e.g. night bus = 11:00 trip time + half the headway). It is not a timetable simulation.
To connect a real backend, implement `SimulationEngine` in `src/simulation/simulate.ts`.

## LIVE DEMO
▶ LIVE DEMO in the top bar runs a ~45 s guided sequence: title → layers → 11:00 vs 00:30 → 27% unreachable →
Andheri East → worst hexagon (identified from the data) → "Why is this red?" → What-If → closing line.
EXIT DEMO or Esc stops it at any point and restores the previous view.

## Cinematic intro
`src/components/intro/` plays once per browser session (top-bar **Intro** replays it; **Skip intro** or Esc leaves):
real Mumbai photos → the real BMC ward boundaries and H3 hexagons drawn through the live map's own projection →
the three layers filled from the data → the live map tilting into 3D (`fill-extrusion` of the real hexagons) →
brand reveal → **Enter the city**. Reduced-motion users get a single still frame with the Enter button.
Photos: six real photographs from Wikimedia Commons, credited in `public/intro/CREDITS.md` and on screen.
GSAP drives the timeline; the intro is a lazy chunk (~80 KB) loaded only when it plays.
The map's **2D / 3D** toggle raises each hexagon by the active layer's value (exaggerated, labelled as such).

## Machine learning and AI (optional feeds from `pipelines/insights/`)
- **Neighbourhood types** (5th layer): k-means clusters of each hexagon's transit profile, from `typologies.json`.
  The inspector shows the hexagon's type on every layer, with how typical it is.
- **AI ward briefings**: two short paragraphs per ward from `ward_briefings.json`, written by Claude from the ward's
  facts and labelled as AI-generated; every number was checked against the data before publishing.
Both files are optional: without them the layer greys out and the inspector sections don't appear.

## Tasks
- [x] Vite + React + TypeScript app in this folder
- [x] Map centred on the 3 wards, ward outlines from `data/ref/demo_wards.geojson`
- [x] Hex layer coloured by `hidden_cost_score.json` → `total`
- [x] Layer toggles: Combined / Money / Disruption / People's time
- [x] Click hex → side panel: total, breakdown bars, reasons (the "Why is this red?" card)
- [x] "Placeholder / simulated data" badges from `metrics.stub` / `metrics.simulated`
- [x] What-if panel (transit interventions, demonstration model)
- [x] Time toggle for transit: 05:00 / 11:00 / 00:30
- [x] LIVE DEMO mode
- [ ] What-if for dig-once (needs Ayush's cluster data)
- [ ] Backup: static build + screenshots + recorded demo video
- [ ] Review the transit pipeline PR (`feat/transit`) — you own it after merge

## Deploy to Vercel
**Live:** https://invisible-bill.vercel.app. The Vercel project `invisible-bill` is linked to this repo with Root
Directory `web`, so pushes deploy automatically (previews for branches, production for `main`). On the free Hobby plan,
Vercel only builds commits whose **author email belongs to the project owner's account**, so teammates' commits and
merges are blocked there. The owner can redeploy by hand (below), or the team can move to a paid plan.

The app is a static site (`web/dist`). Build settings live in `web/vercel.json`.
1. Vercel → **Add New… → Project** → import this repo (grant the Vercel GitHub app access to it, since it's private).
2. Set **Root Directory = `web`**. Keep **"Include files outside the Root Directory in the Build Step"** on: the
   `prebuild` step copies `../data/out` into `public/data`, so the build fails or ships without data if it's off.
3. Node.js: the newest version offered (20+). Deploy. Pushes to `main` redeploy production; PRs get preview URLs.
- CLI: run `vercel` / `vercel --prod` from the **repo root** (not `web/`), so `data/out` is uploaded too.
- The **Ask Dig Once** chat runs on Vercel as a function (`web/api/chat.mjs`, same core as the local
  `server/chat.mjs`). Without a key it answers offline from the same tools. For AI answers, set `ANTHROPIC_API_KEY` as a
  server-side environment variable in the Vercel project (never `VITE_…`, which would expose it in the browser).
- A production URL is public; use Deployment Protection if only the team and judges should see it.
