<div align="center">

<img src="docs/banner.svg" alt="The Invisible Bill: 401 Mumbai neighbourhoods coloured by how many night-shift workplaces are reachable at 00:30" width="100%">

<h3>Mumbai pays three bills nobody sends:<br>in money, in roads dug up again and again, and in night workers' hours.</h3>

<a href="https://invisible-bill.vercel.app"><img alt="Live demo" src="https://img.shields.io/badge/%E2%96%B6%20LIVE%20DEMO-invisible--bill.vercel.app-F5C400?style=for-the-badge&labelColor=0B111A"></a>

<img alt="9 BMC wards" src="https://img.shields.io/badge/wards-9%20BMC-3FC8E0?style=flat-square&labelColor=0B111A">
<img alt="401 hexagons" src="https://img.shields.io/badge/H3%20hexagons-401-3FC8E0?style=flat-square&labelColor=0B111A">
<img alt="9,106 night trips modelled" src="https://img.shields.io/badge/night%20trips%20modelled-9%2C106-3FC8E0?style=flat-square&labelColor=0B111A">
<img alt="617 tender roads" src="https://img.shields.io/badge/BMC%20tender%20roads-617-F18A59?style=flat-square&labelColor=0B111A">
<img alt="Every number sourced" src="https://img.shields.io/badge/every%20number-sourced-43C98B?style=flat-square&labelColor=0B111A">
<br>
<img alt="React 19" src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=white&labelColor=0B111A">
<img alt="MapLibre" src="https://img.shields.io/badge/MapLibre-GL-396CB2?style=flat-square&labelColor=0B111A">
<img alt="three.js" src="https://img.shields.io/badge/three.js-R3F-ffffff?style=flat-square&logo=threedotjs&logoColor=white&labelColor=0B111A">
<img alt="Python" src="https://img.shields.io/badge/pipelines-Python-3776AB?style=flat-square&logo=python&logoColor=white&labelColor=0B111A">
<img alt="Claude" src="https://img.shields.io/badge/Ask%20chat-Claude-D97757?style=flat-square&labelColor=0B111A">

**Track: Smart Cities** · **Hack After Hours 2026** · **[Pitch deck (PDF)](pitch/the-invisible-bill-pitch.pdf)**

**[Live demo](https://invisible-bill.vercel.app)** · **[The idea in 60 seconds](#-the-idea-in-60-seconds)** · **[AI / data](#-the-ai--data-component)** · **[What it does](#-what-it-does)** · **[What's real](#-whats-real-and-what-isnt)** · **[How it works](#-how-it-works)** · **[Run it](#-run-it-locally)** · **[Team](#-team)**

</div>

---

## ⚡ The idea in 60 seconds

**Track: Smart Cities.** The problem: cities make decisions about roads, roadworks and public transport one complaint or one department at a time, so costs that build up *across* departments stay invisible. Who pays for a road that is dug up six times? Who pays when the last bus is gone?

A Mumbai night nurse can't get to her shift by public transport. A road in Kurla is dug up six times in four months. A neighbourhood's roads cost far more to maintain than its residents pay in property tax. Each of these is a **cost someone pays that never appears on any single bill**, so nobody adds them up and nobody fixes them.

**The Invisible Bill adds them up.** It covers every neighbourhood across nine BMC wards, from Govandi/Mankhurd to Borivali, on one map, with:

<table>
<tr>
<td width="33%" valign="top">

### 💰 Money
**₹443 cr a year**

What roads across the nine wards cost to keep up, beyond the property tax those areas bring in. Govandi/Mankhurd alone: ₹150 cr.

<sub>Estimated from BMC ward collections, Ready Reckoner rates, Census 2011 and building footprints</sub>
</td>
<td width="33%" valign="top">

### 🚧 Disruption
**₹27.7 cr re-spent**

Resurfacing roads another agency dug up weeks earlier. LBS Marg: **6 digs in 112 days**. One shared trench would save **₹12.1 cr**.

<sub>Simulated permits on real roads (no ward publishes them), checked against <b>617 real BMC tender roads</b></sub>
</td>
<td width="33%" valign="top">

### ⏱️ People's time
**63% of night trips impossible**

At 00:30, 5,775 of 9,106 trips to 29 night-shift workplaces can't be made by bus, train or metro within 3 hours. At 11:00, all of them can.

<sub>Modelled on real rail, Metro and BEST timetables</sub>
</td>
</tr>
</table>

> **So far, the bill comes to ₹1,701 cr a year**, and it's still incomplete (repeat digging is counted in only 3 wards).
>
> **Mumbai can't fix what it can't see. Now it can.** Each hexagon explains its own score in plain English, shows a ₹ receipt, ranks the fixes that would help most, and exports a one-page report for its ward office.

---

## 🗺 What it does

<img src="docs/screenshots/overview.jpg" alt="The full map: nine wards, five layers, the rail and metro network" width="100%">

| | Feature | What you see |
|---|---|---|
| 🧭 | **One map, five layers** | All hidden costs · Money · Disruption · People's time · Neighbourhood types (k-means ML). 2D/3D toggle, the real rail/metro/bus network, 05:00 / 11:00 / 00:30 departures. |
| ❓ | **"Why is this red?"** | Click any hexagon: its score explained from its own numbers, an itemised **Invisible Bill receipt** in ₹ per year, and an AI ward briefing whose every number is checked against the data. |
| 🔧 | **What if?** + ward fix-list | Night buses, longer Metro hours and other changes applied to the real travel times. A ranked list of the changes that reconnect the most job sites. These are hypotheticals, labelled as such. |
| 📄 | **Ward report** | A one-page printable report per ward, addressed to the people who decide: figures, the fix-list, data gaps, sources. |
| 🙋 | **"Is this right?"** | Feedback on every area, so residents can correct the map ("there *is* a night bus here"). |
| ▶ | **LIVE DEMO** | A ~60 s guided tour: the three costs, the night commute going dark, the worst clash merged into one trench, the BMC records. |
| 🎬 | **Cinematic intro + 3D story** | Real Mumbai photos into the live map, then a three.js story in three acts: money, digging (with the monsoon), the night commute. |
| 💬 | **Ask Dig Once** | *"What's being dug near Kurla in January?"* or *"Which roads in Mankhurd are in BMC tenders?"* Claude answers using tools over our own data, in English, Marathi or Hindi. |

### 🚧 Dig once: the road-works mode

<img src="docs/screenshots/dig-once.jpg" alt="Dig-once mode: trenches on the season timeline, roads dug again and again, the bill for each" width="100%">

- **Season timeline:** scrub from October to the monsoon. Trenches light up as they open; after 31 May they turn blue.
- **Clash receipts:** 22 stretches cut by two or more agencies within 90 days, each with a printed bill. Hit *Merge* and watch the saving stamp.
- **Merge desk and street lab:** a drag-to-merge Gantt chart, and an exploded street section showing every pipe under the road.
- **Before you sign:** a permit check against known pipes, drains that flood, exam season and spare ducts, ending in a notice in English, Marathi and Hindi.
- **On record:** the roads BMC's own tenders say it will rebuild, ward by ward, with links. These are real records, and the strongest case for a "dig once" rule.

<table>
<tr>
<td width="50%"><img src="docs/screenshots/night-transit.jpg" alt="People's time at 00:30: most of the nine wards turn red"><br><sub><b>00:30.</b> Most of the nine wards can't reach most night-shift workplaces by public transport.</sub></td>
<td width="50%"><img src="docs/screenshots/3d-story.jpg" alt="The 3D story, final act: ₹1,701 cr a year so far"><br><sub><b>The 3D story.</b> Money, digging and time stack into one bill: <b>₹1,701 cr a year so far</b>, computed live from the data.</sub></td>
</tr>
</table>

---

## 🧠 The AI / data component

Data analytics is the product, not a decoration on it. Every colour on the map, every ₹ on a receipt and every sentence in "Why is this red?" comes from the models below.

| Component | What it does | Why | How we tested it |
|---|---|---|---|
| **Hidden Cost Score** (`pipelines/fiscal/score.py`) | Combines the three layers into one 0–100 score per hexagon. A layer with no data is skipped, not counted as zero. | One comparable number per neighbourhood tells an official where to look first. | `robustness.py` re-ranks every hexagon under 2,000 random weightings: a red hexagon has to stay red whatever weights you pick. `scripts/integrate.py --check` confirms every layer covers all 401 hexagons. |
| **Night-commute model** (`pipelines/transit/`) | Connection-scan routing on merged rail, Metro and BEST timetables, from every hexagon to 29 workplaces, at 05:00, 11:00 and 00:30. | "Stranded" has to come from real timetables, not guesses. | The original 79 hexagons are unchanged after the nine-ward re-run. A 15-trip sheet compares the model with Google Maps by hand (`validation/night_trip_checks.csv`, in progress). A feed anomaly (BEST route A-273) was traced and reported. |
| **Dig-once clash detection and forecast** (`pipelines/digonce/`) | Finds digs within 50 m and 90 days of each other, prices the shared trench, and **forecasts** with a lognormal overrun model which trenches will still be open on 31 May. | Turns "roads keep getting dug" into a ₹ figure and a deadline. | `validate.py` checks the output against the data contract. The seeded simulation reproduces exactly. Clash and saving figures spot-checked on LBS Marg (6 digs, ₹12.1 cr). |
| **Tender-road matching** (`match_tenders.py`) | Reads three BMC tender PDFs (617 roads) and places each named road on an OSM street. | Real road-works data for every ward, where no permit data exists. | Conservative by design: exact or near-exact names, same ward, same road number, never ambiguous. Wrong matches found by hand (road numbers, side strips) became rules. Unplaced roads are listed, never guessed. |
| **Neighbourhood types** (`pipelines/insights/typologies.py`) | k-means (scikit-learn) on six transit features per hexagon. | Groups places that need the same fix. | k = 3 to 7 tried. The best silhouette is kept (k = 4, 0.45, 314 hexagons). |
| **AI ward briefings** (`ward_briefings.py`, Claude) | Two plain-English paragraphs per ward from that ward's computed facts. | Officials read sentences, not tables. | Any briefing containing a number or time not in the ward's facts is **rejected automatically**. Labelled as AI-written on screen. |
| **Ask Dig Once** (`web/server/core.mjs`, Claude Opus with tools) | Answers questions such as "what's being dug near Kurla in January?" in English, Marathi or Hindi. | Residents and engineers ask questions; they don't read GeoJSON. | Claude answers only from tool results over our files (strict tool schemas) and cites permit and clash ids. Tested live on sample questions; Marathi and Hindi samples are built into the panel. Falls back to deterministic offline answers without a key. |

## 🔍 What's real, and what isn't

We'd rather tell you than have you find out. Every simulated value carries `"simulated": true` in the data **and** a label on screen.

| Data | Status | Source |
|---|---|---|
| Ward boundaries, hexagon grid (H3 res 8, 401 cells) | 🟢 **Real** | Datameet `BMC_Wards.geojson` |
| Road-works tenders | 🟢 **Real** | BMC tenders [E-322](https://www.mcgm.gov.in/irj/go/km/docs/documents/Tenders/ETH/ETH_8000061452_E322%20LIST%20OF%20ROADS.pdf) (Jan 2024), [W-421](https://portal.mcgm.gov.in/irj/go/km/docs/documents/Tenders/ETH/ETH_7000021473_020922.pdf) (Aug 2022), [W-414](https://portal.mcgm.gov.in/irj/go/km/docs/documents/Tenders/ETH/ETH_7000026997_151222.pdf) (Nov 2022): 617 roads |
| Waterlogging spots | 🟢 **Real**, approximate points | News reports; each point's precision noted |
| Night travel times | 🟡 **Modelled** on real timetables | Community GTFS (suburban rail, Metro, BEST); 15 trips being hand-checked |
| Property tax per area | 🟡 **Estimated** from real ward totals | BMC collections, Ready Reckoner rates, Census 2011 |
| Utility digging permits | 🟠 **Simulated** (K/E, H/E, L) | No Mumbai ward publishes them; a fixed, seeded rule places them on real OSM roads |
| Dig scores in the six new wards | ⚪ **Missing** | Shown grey as "no data", never as zero (zero would mean "no problem here") |

---

## 🧱 How it works

```mermaid
flowchart LR
  subgraph SRC[Public data]
    A1[GTFS timetables<br/>rail · Metro · BEST]
    A2[BMC tax · Ready Reckoner<br/>Census 2011]
    A3[BMC road tenders<br/>OpenStreetMap · news]
  end
  subgraph PIPE[Offline pipelines · Python]
    P1[pipelines/transit<br/>Vedansh]
    P2[pipelines/fiscal<br/>Aryan]
    P3[pipelines/digonce<br/>Ayush]
    P4[pipelines/insights<br/>k-means · AI briefings]
  end
  subgraph OUT[One contract · data/out]
    C1[(401 H3 hexagons<br/>score · metrics · reasons<br/>+ simulated flag)]
    C2[(hidden_cost_score<br/>invisible_bill)]
  end
  subgraph APP[web/ · React + MapLibre]
    W1[Map · inspector · What-if]
    W2[LIVE DEMO · 3D story]
    W3[Ward reports]
    W4[Ask Dig Once<br/>Claude + tools]
  end
  A1 --> P1
  A2 --> P2
  A3 --> P3
  P1 & P2 & P3 --> C1
  P1 --> P4
  C1 --> C2
  C1 & C2 --> W1 & W2 & W3 & W4
```

- **One join key:** every layer writes `{ h3_id: { score 0–100 | null, metrics, reasons } }` for the same 401 hexagons (`CLAUDE.md`). A higher score means a higher hidden cost. `null` means no data, and the combined score skips it rather than counting it as zero.
- **Re-runnable:** each pipeline records its sources and assumptions in its README. `python scripts/integrate.py --check` confirms every layer covers every hexagon, then rebuilds the combined outputs.
- **The web app only reads files.** No backend apart from the chat, which runs as a Vercel function.

<details>
<summary><b>Inside each layer</b> (click to open)</summary>

**💰 Money** ([pipelines/fiscal](pipelines/fiscal/README.md))
- Road length and surface per hexagon (OSM) give the maintenance cost.
- Building footprints × Ready Reckoner rates × Census slum shares give property tax, calibrated to BMC's ward collections.
- The shortfall per resident and per hexagon feeds the Invisible Bill.

**🚧 Disruption** ([pipelines/digonce](pipelines/digonce/README.md))
- Permits are simulated on real roads (agency mix, durations, overruns).
- Clashes: digs within 50 m and 90 days of each other.
- Merge savings use BMC's 2023 reinstatement rates.
- A lognormal overrun model gives P(open on 31 May).
- Hidden-cost flags: known pipes, drains that flood, exam season, spare ducts, contractor record.
- On top of that, real BMC tender roads and per-hexagon real signals for all nine wards.

**⏱️ People's time** ([pipelines/transit](pipelines/transit/README.md))
- A connection-scan model on merged rail, Metro and BEST timetables, from every hexagon to 29 night-shift workplaces, at 05:00, 11:00 and 00:30.
- Auto fares for trips transit can't make, and "no stop nearby" kept separate from "stranded".

**🧠 Insights** ([pipelines/insights](pipelines/insights/README.md))
- k-means neighbourhood types (best silhouette, k = 4).
- AI ward briefings that are rejected if they contain any number not in the ward's facts.
</details>

---

## 🏃 Run it locally

```bash
git clone https://github.com/aryankh2911/Triaxon2.0XHackAfterHours.git
cd Triaxon2.0XHackAfterHours/web
npm install
npm run dev:full        # http://localhost:5173: the app plus the Ask chat
```

| Open | To see |
|---|---|
| `/` | The full app, with the cinematic intro |
| `/#app` | Straight to the map |
| `/#dig` | Dig-once mode |
| `/#story` | The 3D story (scroll or ← → between acts) |

**AI chat (optional):** put `ANTHROPIC_API_KEY=…` in a `.env` file at the repo root. It's git-ignored; never commit it. Without a key, the chat answers offline from the same tools.

<details>
<summary><b>Re-run the data pipelines</b></summary>

```bash
python -m venv .venv && source .venv/bin/activate     # Windows: .venv\Scripts\activate
pip install -r requirements.txt
# follow each pipeline's README, then:
python scripts/integrate.py            # check coverage and rebuild the combined score, bill and reports
```
On Windows, if you get SSL "unable to get local issuer certificate" errors, run `git config --global http.sslBackend schannel`.
</details>

**Deploy:** pushes to `main` redeploy [invisible-bill.vercel.app](https://invisible-bill.vercel.app). `web/vercel.json` builds the static app plus the chat function; set `ANTHROPIC_API_KEY` in Vercel for AI answers. Details are in [web/README.md](web/README.md#deploy-to-vercel).

---

## 🗂 Repo map

```
pipelines/
  fiscal/      💰 Aryan    property tax vs road cost, combined score, Invisible Bill, ward report cards
  digonce/     🚧 Ayush    permit simulator, clashes, savings, monsoon risk, BMC tenders, real signals
  transit/     ⏱️ Vedansh  GTFS feeds, night travel-time model, network export, validation sheet
  insights/    🧠 Vedansh  k-means neighbourhood types, verified AI ward briefings
web/                       React app: map, inspector, What-if, LIVE DEMO, intros, ward report, Ask chat
  api/chat.mjs             the chat as a Vercel function
data/ref/                  ward polygons (committed)
data/out/                  the contract files the app reads
reports/                   ward report cards (markdown)
scripts/                   integrate.py, build_areas.py, progress report
docs/                      screenshots, expansion feasibility, banner
```

---

## 👥 Team

<table>
<tr>
<td align="center" width="33%"><b>Aryan</b><br><a href="https://github.com/aryankh2911">@aryankh2911</a><br>💰 Money + combined score<br><sub>fiscal pipeline · Invisible Bill · ward reports · integration</sub></td>
<td align="center" width="33%"><b>Ayush</b><br><a href="https://github.com/t95yvt8brv-cyber">@t95yvt8brv-cyber</a><br>🚧 Disruption (dig once)<br><sub>dig-once pipeline · BMC tenders · dig mode · 3D story · Ask chat</sub></td>
<td align="center" width="33%"><b>Vedansh</b><br><a href="https://github.com/f20250130">@f20250130</a><br>⏱️ People's time + the map<br><sub>transit model · web app · cinematic intro · ML + AI insights</sub></td>
</tr>
</table>

**How we work:**
- One branch per layer, with PRs into `main` reviewed by a teammate.
- Nobody changes the data contract (`CLAUDE.md`) alone.
- `python scripts/progress_report.py` builds a team progress report.

## 📚 Datasets, models, libraries and APIs (with licences)

**Datasets**
| Source | Used for | Licence |
|---|---|---|
| [Datameet Municipal_Spatial_Data](https://github.com/datameet/Municipal_Spatial_Data) | BMC ward boundaries | CC BY-SA 2.5 India |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) (via OSMnx and Overpass) | Roads, buildings, schools, shops, pipelines, Metro lines | ODbL 1.0 · © OpenStreetMap contributors |
| [Google Open Buildings v3](https://sites.research.google/open-buildings/) | Building footprints (money layer) | CC BY 4.0 and ODbL |
| [Mumbai Suburban Rail GTFS](https://github.com/TracksideTransport/Mumbai-Suburban-Rail-GTFS) | Train timetables | No licence file in the repo; credited, used as published |
| [Mumbai Metro GTFS](https://github.com/TracksideTransport/Mumbai-Metro-GTFS) | Metro timetables | MIT |
| [BEST GTFS (croyla)](https://github.com/croyla/mumbai-gtfs) | Bus timetables | MIT-0 |
| BMC tender documents E-322, W-421, W-414 ([BMC portal](https://www.mcgm.gov.in)) | Road-works records | Public government documents, linked at source |
| BMC ward tax collections, [MCGM Census 2011 FAQ](https://portal.mcgm.gov.in), Ready Reckoner rates | Money layer calibration, population | Public data, cited in `pipelines/fiscal/README.md` |
| [Open-Meteo](https://open-meteo.com/) | Air quality | CC BY 4.0 |
| News reports (Free Press Journal, DNA) | Waterlogging spots | Facts cited with links in `pipelines/digonce/ref/flood_spots.json` |
| [CARTO Dark Matter](https://carto.com/basemaps) | Basemap tiles | © CARTO, © OpenStreetMap contributors |
| Wikimedia Commons photos | Cinematic intro | CC BY / CC BY-SA, per photo in [CREDITS.md](web/public/intro/CREDITS.md) |

**Models and APIs**
| Model / API | Used for | Terms |
|---|---|---|
| Anthropic Claude (Opus 5.5) via the Claude API | Ask Dig Once chat, ward briefings | [Anthropic commercial terms](https://www.anthropic.com/legal/commercial-terms); the key stays server-side, never committed |
| scikit-learn k-means | Neighbourhood types | BSD-3-Clause |
| Overpass API, Nominatim | OSM downloads, geocoding a few flood spots | [OSMF usage policies](https://operations.osmfoundation.org/policies/) |

**Libraries**
| Python | Licence | JavaScript | Licence |
|---|---|---|---|
| osmnx | MIT | React, Vite, Tailwind CSS | MIT |
| geopandas, pandas, numpy, shapely, networkx, scikit-learn | BSD-3-Clause | MapLibre GL JS | BSD-3-Clause |
| h3, requests | Apache-2.0 | three.js, @react-three/fiber, @react-three/postprocessing | MIT |
| gtfs-kit, folium, pyproj, truststore, s2sphere | MIT | postprocessing | Zlib |
| | | h3-js, @anthropic-ai/sdk | Apache-2.0 |
| | | lucide-react | ISC |
| | | GSAP | GSAP Standard "no charge" licence |
| | | Overpass, Overpass Mono, Anek Devanagari (fontsource) | SIL OFL 1.1 |

All code in this repository was written during the event window (first commit: 30 Nov 2026, 11:19).

<div align="center">

<br>

**Mumbai can't fix what it can't see. Now it can.**

</div>
