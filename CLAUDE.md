# Project rules — The Invisible Bill (Mumbai)

## Data contract (do not change without telling all three people)
- Join key: H3 index at resolution 8, field `h3_id`. Labels use BMC ward names.
- `data/out/areas.geojson` — features with `h3_id`, `ward`, `population`.
- `data/out/layer_fiscal.json`, `layer_digonce.json`, `layer_transit.json`:
  `{ "<h3_id>": { "score": 0-100, "metrics": {...}, "reasons": ["..."] } }`
  - higher score = higher hidden cost
  - `reasons` are short human sentences, most important first
- `data/out/hidden_cost_score.json`:
  `{ "<h3_id>": { "total": 0-100, "breakdown": {"fiscal":n,"dig":n,"transit":n}, "reasons": [...] } }`
- Currency: INR. Simulated data must set `"simulated": true` in its metrics.

## Conventions
- Pipelines are offline Python scripts that write to `data/out/`. The web app only reads those files.
- Raw downloads go in `data/raw/` (git-ignored). Record every source URL and every cost assumption in the pipeline's README.
- One branch per layer: `feat/fiscal`, `feat/digonce`, `feat/transit`, `feat/web`.
