# The Invisible Bill — Mumbai

> Cities don't fail because of what they spend. They fail because of costs nobody sees.

One map, three hidden costs, one **Hidden Cost Score** per area:

| Layer | Hidden cost | Question |
|---|---|---|
| Fiscal health | 💰 Money | Which areas can't pay for their own infrastructure? |
| Dig once | 🚧 Disruption | Which roadworks clash and could be merged before the monsoon? |
| Shift-worker transit | ⏱️ People's time | Who is stranded at 5am or after midnight? |

## Layout

```
pipelines/fiscal/    Person A — roads, ready reckoner, property-tax yield, score
pipelines/digonce/   Person B — simulated permits, overlap detection, savings
pipelines/transit/   Person C — GTFS build, 5am vs 11am travel times
data/raw/            downloaded sources (git-ignored)
data/out/            contract files consumed by the web app
web/                 React + deck.gl map
```

See `CLAUDE.md` for the data contract.
