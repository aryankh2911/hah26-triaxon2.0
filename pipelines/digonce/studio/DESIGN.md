# Dig-once studio: design system and what's next

## The idea
Every visual comes from the street itself: wet asphalt at night, barricade tape, the paint marks utilities spray on roads, fresh concrete, floodwater. Hazard stripes appear **only** where something is actually wrong (re-dug new road, overdue trench, monsoon cliff). The fixed state is pale and still.

## Tokens
| Token | Hex | Used for |
|---|---|---|
| Cloudburst | `#0e1b26` | page base (night sky before rain) |
| Asphalt / raised | `#152431` / `#1d3141` | panels |
| Ink / mist | `#e4ecef` / `#93a8b6` | text |
| Concrete | `#dce3e0` | merged, resolved, primary buttons |
| Flood | `#3fa7dc` | anything open during the monsoon |
| Status (dataviz palette) | warning `#fbb315`, serious `#f18a59`, critical `#dc3c3d`, good `#0aac23` | clash, re-dig, recovered |
| Utilities, in depth order | telecom `#00a888`, gas `#d28e05`, power `#e04f5f`, water `#338ced`, sewer `#0aac23`, metro `#9887ef` | receipt lines, X-ray pipes; always next to a text label |

The utility palette passes the dataviz validator (lightness band, chroma, colour-blind and normal-vision separation) **in depth order on the dark surface**. Six utilities can't all be told apart on a map, so the map colours trenches by clash state instead and leaves utility identity to the labelled receipt and X-ray. Telecom is aqua, not the street-paint orange, because orange and red failed the normal-vision check.

Type: **Big Shoulders Stencil Display** (road-marking stencils) for numbers and headings, **Mukta** (Ek Type; Latin and Devanagari, so Marathi and Hindi notices match) for everything else, **Courier Prime** only inside the thermal receipt. All fonts are bundled for offline demos.

## Screens
1. **Monsoon Descent** (intro, 15 s): the real road network of K/E, H/E and L in 3D. Trenches crack open on their permit dates, rain builds toward May, flood water rises at 31 May and still-open trenches turn blue, then the "bill" rises out of the city as hex columns sized by money wasted.
2. **Clash map**: extruded hexes (height and colour = money wasted), trenches by state, real metro lines, rain overlay after 31 May, a season timeline you can scrub or play.
3. **The Invisible Bill**: a thermal receipt per clash. Merge → green MERGED stamp, KPIs recount, hexes sink, timeline area shrinks.
4. **X-ray street**: cutaway of the road. "As planned" cuts it once per agency and leaves a quilt of patches. "Merged" cuts once, lays lines deepest first.
5. **Before you sign**, **Who pays**, **Monsoon watch**: the permit check, the people cost, and the cliff.

## Wilder ideas (not built yet, ranked by wow per hour)
| Idea | What the audience sees | Effort |
|---|---|---|
| **Sound of the season** | Each dig is a low thud as it opens, a clash is a dissonant chord, rain fades in after 31 May; merging resolves the chord. Web Audio, no assets. | 1–2 h |
| **Judge digs a road** | A QR code on screen opens "Before you sign" on a judge's phone; their proposed dig and verdict appear on the projector live. | 2–3 h (needs a tiny shared endpoint) |
| **Real receipt printer** | A USB thermal printer at the table prints the bill for the road a judge picks. | 1 h + a ₹2–3k printer |
| **The waste ticker** | A stock-ticker band: "₹ re-spent on roads this season" counting up in real time at the season's daily rate. | 30 min |
| **Three bills, one city** (whole dashboard) | The combined view opens as one long receipt that tears along perforations into Fiscal, Dig and Transit; hex columns stack the three costs in one tower. | 3–4 h, needs Vedansh |
| **Patch-quilt poster** | Each clash road rendered as a top-down quilt of mismatched patches, printed as a poster for the slides. | 1 h |
| **Phone AR street** | Point a phone at a road to see pipes underground (WebXR). | Risky in 24 h; skip |
