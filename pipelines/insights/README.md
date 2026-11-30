# Insights — machine learning and AI on top of the layers (owner: Vedansh)

Two extra outputs for the web map. Neither is part of the scoring contract, and neither changes any score.

## 1. Neighbourhood typologies (machine learning) — `typologies.py`
Unsupervised **k-means clustering** (scikit-learn) on six transit features per hexagon: share of job sites
unreachable at 00:30, 05:00 and 00:30 slowdown vs midday, typical midday trip, share of job sites within an hour at
midday, and stops within walking distance. Features are standardised; k = 3–7 is tried with 20 restarts each and the
k with the best **silhouette score** is kept (currently k = 4, silhouette 0.45, 314 hexagons). Clusters are named by
fixed rules on their centres, not by hand:

| Type | Hexes | Centre |
|---|---|---|
| Connected round the clock | 86 | 20% of night trips unreachable |
| Fine by day, stranded at night | 131 | 63% of sites within an hour at midday, 74% unreachable at 00:30 |
| Far from jobs, dark at night | 71 | 18% within an hour at midday, 88% unreachable at 00:30 |
| Slow mornings, cut off at night | 26 | 05:00 trips 1.6× midday, 89% unreachable at 00:30 |

Hexagons with no stop within 1.2 km are not typed. Money is attached as context only (fiscal data covers 3 wards).

```bash
.venv/Scripts/python pipelines/insights/typologies.py      # → data/out/typologies.json
```

## 2. AI ward briefings — `ward_briefings.py`
Two short paragraphs per ward, written by **Claude** strictly from that ward's facts, for municipal readers.
1. `facts` computes each ward's facts from `data/out` (transit, typologies, network map, fiscal, areas).
2. `generate` sends the facts to Claude (`claude-opus-5-5`, structured JSON output, server-side refusal fallback)
   and needs Anthropic credentials (`ANTHROPIC_API_KEY` or `ant auth login`); or `import` takes briefings written
   elsewhere.
3. Every number in a briefing is checked against that ward's facts (plus the fixed analysis settings: 00:30 / 05:00 /
   11:00, the 00:00–01:00 window, 3 hours, 60 minutes, 1.2 km). A briefing with any other number is rejected.

The current `data/out/ward_briefings.json` was written by Claude in an assisted coding session (no API key was
available) and passed the same check. Re-run `generate` to regenerate through the API.

```bash
.venv/Scripts/python pipelines/insights/ward_briefings.py facts
.venv/Scripts/python pipelines/insights/ward_briefings.py generate
```
