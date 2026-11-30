# Dig-once layer + What-if panel logic — owner: Ayush (Person B)

Branch: `feat/digonce`

## Question
Which roadworks clash and could be merged, ideally before the monsoon digging ban (≈ June–September)?

## Output
- `data/out/layer_digonce.json` (contract in `CLAUDE.md`), with extra key `clusters` per hex:
  `[{ "segment_ids": [...], "agencies": [...], "windows": [...], "savings_inr": n, "closure_days_saved": n }]`

## Tasks
- [ ] Road segments: `osmnx` edges for the 3 wards (share the download with Aryan)
- [ ] Simulated permits (mark `"simulated": true`): agencies MGL gas, Adani Electricity/BEST, telecom, BMC water/sewer, MMRDA Metro, BMC road concretisation; random segment + start/end dates over 12 months
- [ ] Overlap rule: same segment or within 50 m, windows ≤ 90 days apart → cluster
- [ ] Monsoon rule: flag any dig whose window crosses 1 June–30 Sept
- [ ] Savings model: shared excavation + reinstatement ₹/m, closure days saved (cite sources)
- [ ] Score per hex = percentile of (wasted ₹ + closure days); reasons like "4 digs on LBS Marg within 60 days"
- [ ] What-if logic (JS or FastAPI): merge a cluster → new savings and new hex score; add a 5am bus → stranded workers reached (uses transit output)
- [ ] Slides deck owner

## Rules
- Say clearly on the map and slides that permits are simulated.
- Only overwrite your own output file. Stub: `python scripts/make_stubs.py --only digonce`.
