# Ward report card: H-East · Bandra East / Santacruz East

*The Invisible Bill · generated 2026-11-30 from the team's pipeline outputs*

**Invisible bill: ₹76.0 cr a year**, about ₹1,303 per resident, for 582,856 residents across 20 hexagons.

| Line item | ₹ per year | Status |
|---|---|---|
| 💰 Fiscal shortfall | ₹43.4 cr | calibrated to BMC FY2024-25 ward collection |
| 🚧 Repeat digging | ₹5.5 cr | SAMPLE data |
| ⏱️ Night commute | ₹27.1 cr | assumes 3% night-shift share (range 1–5%) |

At 00:30, **18% of home-to-job trips** from this ward have no public transport within 3 hours.

## Five worst hexagons

| Hexagon | Score | Bill / yr | Stays in worst quarter* | Main reasons |
|---|---|---|---|---|
| `88608b0b07fffff` | 69 | ₹1.4 cr | 0% | ⏱️ No transit at 00:30 to 5 of 20 job sites, e.g. Hiranandani Hospital (Powai): ₹233 auto instead; 💰 Earns ≈ ₹79L property tax per lane-km of road it needs, 1.0× the demo-area median |
| `88608b0b57fffff` | 59 | ₹7.5 cr | 35% | 💰 Earns ≈ ₹48L property tax per lane-km of road it needs, 0.6× the demo-area median; ⏱️ No transit at 00:30 to 3 of 20 job sites, e.g. Hiranandani Hospital (Powai): ₹289 auto instead |
| `88608b0b2bfffff` | 51 | ₹3.4 cr | 0% | ⏱️ No transit at 00:30 to 5 of 20 job sites, e.g. Hiranandani Hospital (Powai): ₹208 auto instead; 💰 Earns ≈ ₹109L property tax per lane-km of road it needs, 1.4× the demo-area median |
| `88608b0b23fffff` | 51 | ₹2.5 cr | 0% | ⏱️ No transit at 00:30 to 5 of 20 job sites, e.g. Hiranandani Hospital (Powai): ₹207 auto instead; 💰 Earns ≈ ₹179L property tax per lane-km of road it needs, 2.2× the demo-area median |
| `88608b0b01fffff` | 50 | ₹2.5 cr | 0% | ⏱️ No transit at 00:30 to 5 of 20 job sites, e.g. Hiranandani Hospital (Powai): ₹238 auto instead; 💰 Earns ≈ ₹126L property tax per lane-km of road it needs, 1.6× the demo-area median |

*Share of 2,000 random weightings of the real layers under which the hexagon stays in the worst quarter.

## What if the informal housing is redeveloped?

Rehab flats (300 sq ft) are exempt from property tax, so they add **₹0**. The developer's sale flats would add about **₹49.0 cr a year**, against a fiscal shortfall of ₹43.4 cr.

## Solutions

Each fix answers a cost measured above, ranked by the ₹ of this ward's bill it addresses. "Addresses" is the cost the fix targets, not a guaranteed saving.

### 1. Redevelop with a bigger sale and commercial share

- **Problem it fixes:** 💰 informal housing pays little or no property tax
- **Evidence:** rehab flats are 300 sq ft and exempt, so they add ₹0; the most informal hexagon (`88608b0b39fffff`) has 24 ha of informal floor space
- **Addresses:** ≈₹49.0 cr a year from developer sale flats (range ₹35.6 cr–₹62.4 cr), more than the whole ₹43.4 cr shortfall; more sale or commercial floor space raises this

### 2. 00:30 feeder buses from the worst hexagons to the nearest late-running rail station

- **Problem it fixes:** ⏱️ night commute cost of ₹27.1 cr a year
- **Evidence:** in the 5 costliest hexagons (`88608b0b39fffff`, `88608b0b2bfffff`, `88608b0b03fffff`, `88608b0b23fffff`, `88608b0b01fffff`), an average of 5 of 20 job sites have no transit at 00:30, while suburban trains run until about 01:00
- **Addresses:** ₹13.7 cr a year of night-commute cost for ≈7,574 night-shift workers (51% of the ward's night-commute line)

### 3. Run Metro Line 3 (Aqua) later at night

- **Problem it fixes:** ⏱️ the Metro stops well before the suburban trains
- **Evidence:** Metro Line 3 (Aqua) serves this ward and its last trains run at about 22:30 in our timetable, against about 01:00 for suburban trains, so trips at 00:30 fall back to buses, autos or long walks
- **Addresses:** part of the ₹27.1 cr night-commute line; the exact share needs a timetable run with later service

### 4. Night shuttle run with SEEPZ (Andheri E)

- **Problem it fixes:** ⏱️ night-shift staff can't reach a major nearby employer
- **Evidence:** SEEPZ (Andheri E) is 7 km away, yet has no transit at 00:30 from 18 of this ward's 20 hexagons; the auto costs ₹157–267
- **Addresses:** the commute of that employer's night staff living in those 18 hexagons

### 5. One shared roadworks calendar, with digs finished before the monsoon ban

- **Problem it fixes:** 🚧 the same roads dug up by different agencies at different times
- **Evidence:** pending: the dig-once layer is still sample data
- **Addresses:** ₹ to be calculated once the real dig-once layer lands

## Data notes

- Fiscal: Google Open Buildings footprints, Ready Reckoner ranges, SRA slum clusters, calibrated to BMC ward collections.
- Transit: community GTFS feeds (suburban rail, Metro, BEST), routed at 05:00, 11:00 and 00:30.
- Population: MCGM ward totals split by Census 2011 slum share over informal vs formal floor area.
- Still sample: dig.
