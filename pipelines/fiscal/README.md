# Fiscal layer + Hidden Cost Score — owner: Aryan (Person A)

Branch: `feat/fiscal` (score work can go on `feat/score`)

## Question
Which areas can't pay for their own infrastructure?

## Output
- `data/out/layer_fiscal.json` (contract in `CLAUDE.md`)
- `data/out/hidden_cost_score.json` (combined score)

## Tasks
- [ ] Roads per hex: `osmnx` road network for the 3 wards → lane-km by road class per `h3_id`
- [ ] Upkeep cost: ₹ per lane-km per year by class (cite BMC budget / concretisation tender figures)
- [ ] Property value per hex: IGR Maharashtra Ready Reckoner rates by zone → ₹/m²
- [ ] Tax yield proxy: property value × built-up area estimate × BMC capital-value tax rate → ₹/ha
- [ ] Metric: yield ÷ upkeep; score = percentile of the gap (higher = worse)
- [ ] Reasons, e.g. "Tax yield ₹4.1L/ha vs ₹9.8L/ha road upkeep"
- [ ] Hidden Cost Score: percentile-normalise the 3 layer scores, weighted sum (default 1/3 each), top reasons from each layer
- [ ] "Why is this red?" card data: keep `breakdown` + `reasons` ordered by contribution

## Rules
- Write every cost assumption with its source in this README.
- Only overwrite your own output files. Stubs: `python scripts/make_stubs.py --only fiscal`.
