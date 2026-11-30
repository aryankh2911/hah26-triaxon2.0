# Map frontend — owner: Vedansh (Person C)

Branch: `feat/web`

## Stack
React + Vite, `react-map-gl` + `maplibre-gl`, deck.gl `H3HexagonLayer`, free CARTO/Protomaps basemap.

## Input
Reads only `data/out/*.json` / `areas.geojson` (copy or symlink into `web/public/data/`). Stubs already exist, so start now.

## Tasks
- [ ] `npm create vite@latest . -- --template react` in this folder
- [ ] Map centred on the 3 wards, ward outlines from `data/ref/demo_wards.geojson`
- [ ] Hex layer coloured by `hidden_cost_score.json` → `total`
- [ ] Layer toggles: Fiscal / Dig-once / Transit / Combined
- [ ] Click hex → side panel: total, breakdown bars, reasons (the "Why is this red?" card)
- [ ] "Simulated data" badge when `metrics.simulated` is true
- [ ] What-if panel shell (logic from Ayush): sliders + savings counter
- [ ] Time toggle for transit: 05:00 / 11:00 / 00:30
- [ ] Backup: static build + screenshots + recorded demo video
- [ ] Review the transit pipeline PR (`feat/transit`) — you own it after merge
