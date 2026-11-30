# The Invisible Bill — Mumbai

> Cities don't fail because of what they spend. They fail because of costs nobody sees.

One map, three hidden costs, one **Hidden Cost Score** per area, for BMC wards **K-East, H-East and L**.

| Layer | Hidden cost | Question | Owner |
|---|---|---|---|
| Fiscal health + combined score | 💰 Money | Which areas can't pay for their own infrastructure? | Aryan (A) |
| Dig once + what-if logic | 🚧 Disruption | Which roadworks clash and could be merged before the monsoon? | Ayush (B) |
| Shift-worker transit + map frontend | ⏱️ People's time | Who is stranded at 5am or after midnight? | Vedansh (C) |

Each folder's README has that person's task list.

## Setup
```bash
git clone https://github.com/aryankh2911/Triaxon2.0XHackAfterHours.git
cd Triaxon2.0XHackAfterHours
python -m venv .venv
.venv/Scripts/activate        # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
python scripts/make_stubs.py  # regenerates fake contract files in data/out/
```
SSL "unable to get local issuer certificate" errors on Windows: run `git config --global http.sslBackend schannel`; Python already uses the OS certificate store through `truststore`.

## How we work
1. Work on your own branch: `feat/fiscal`, `feat/digonce`, `feat/transit`, `feat/web`.
2. Only write your own files in `data/out/`. Never change the contract alone (see `CLAUDE.md`).
3. Push your branch, open a PR into `main`, and get one teammate to look before merging. Nobody pushes to `main` directly.
4. Pull `main` into your branch often (`git pull origin main`) so integration never surprises anyone.
5. Tick boxes in your GitHub issue as you finish tasks. `python scripts/progress_report.py` builds a team progress report from issues, branches, PRs and whether each output file is still a stub.

## Layout
```
pipelines/fiscal/    Aryan   — roads, ready reckoner, property-tax yield, combined score
pipelines/digonce/   Ayush   — simulated permits, overlap detection, savings, what-if
pipelines/transit/   Vedansh — GTFS feeds, 5am vs 11am travel times
web/                 Vedansh — React + deck.gl map
scripts/             shared helpers (stubs, ward extraction)
data/ref/            small committed reference data (demo ward polygons)
data/out/            contract files the web app reads (stubs until replaced)
data/raw, data/interim  downloads and intermediate files (git-ignored)
```

## Data credits
- Ward boundaries: Datameet Municipal_Spatial_Data (CC BY-SA 2.5 India)
- Road network, POIs: © OpenStreetMap contributors (ODbL)
- Transit feeds: see `pipelines/transit/README.md`
