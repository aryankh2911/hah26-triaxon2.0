# Ward report card: K-East · Andheri East

*The Invisible Bill · generated 2026-11-30 from the team's pipeline outputs*

**Invisible bill: ₹168.1 cr a year**, about ₹1,951 per resident, for 861,760 residents across 34 hexagons.

| Line item | ₹ per year | Status |
|---|---|---|
| 💰 Fiscal shortfall | ₹67.8 cr | calibrated to BMC FY2024-25 ward collection |
| 🚧 Repeat digging | ₹8.3 cr | SAMPLE data |
| ⏱️ Night commute | ₹92.0 cr | assumes 3% night-shift share (range 1–5%) |

At 00:30, **36% of home-to-job trips** from this ward have no public transport within 3 hours.

## Five worst hexagons

| Hexagon | Score | Bill / yr | Stays in worst quarter* | Main reasons |
|---|---|---|---|---|
| `88608b549bfffff` | 85 | ₹13.6 cr | 100% | 💰 Earns ≈ ₹35L property tax per lane-km of road it needs, 0.4× the demo-area median; ⏱️ No transit at 00:30 to 10 of 20 job sites, e.g. Hinduja Hospital (Mahim): ₹229 auto instead |
| `88608b54b1fffff` | 85 | ₹10.2 cr | 71% | ⏱️ No transit at 00:30 to 16 of 20 job sites, e.g. Bandra Kurla Complex: ₹205 auto instead; 💰 Earns ≈ ₹72L property tax per lane-km of road it needs, 0.9× the demo-area median |
| `88608b54b3fffff` | 80 | ₹12.8 cr | 71% | ⏱️ No transit at 00:30 to 16 of 20 job sites, e.g. Bandra Kurla Complex: ₹204 auto instead; 💰 Earns ≈ ₹73L property tax per lane-km of road it needs, 0.9× the demo-area median |
| `88608b54b7fffff` | 78 | ₹15.2 cr | 80% | ⏱️ No transit at 00:30 to 16 of 20 job sites, e.g. Bandra Kurla Complex: ₹227 auto instead; 💰 Earns ≈ ₹68L property tax per lane-km of road it needs, 0.8× the demo-area median |
| `88608b54dbfffff` | 74 | ₹1.9 cr | 80% | 💰 Earns ≈ ₹31L property tax per lane-km of road it needs, 0.4× the demo-area median; ⏱️ No transit at 00:30 to 9 of 20 job sites, e.g. Hinduja Hospital (Mahim): ₹209 auto instead |

*Share of 2,000 random weightings of the real layers under which the hexagon stays in the worst quarter.

## What if the informal housing is redeveloped?

Rehab flats (300 sq ft) are exempt from property tax, so they add **₹0**. The developer's sale flats would add about **₹62.6 cr a year**, against a fiscal shortfall of ₹67.8 cr.

## Solutions

Each fix answers a cost measured above, ranked by the ₹ of this ward's bill it addresses. "Addresses" is the cost the fix targets, not a guaranteed saving.

### 1. Redevelop with a bigger sale and commercial share

- **Problem it fixes:** 💰 informal housing pays little or no property tax
- **Evidence:** rehab flats are 300 sq ft and exempt, so they add ₹0; the most informal hexagon (`88608b4659fffff`) has 30 ha of informal floor space
- **Addresses:** ≈₹62.6 cr a year from developer sale flats (range ₹45.5 cr–₹79.6 cr), 92% of the shortfall; more sale or commercial floor space raises this

### 2. 00:30 feeder buses from the worst hexagons to the nearest late-running rail station

- **Problem it fixes:** ⏱️ night commute cost of ₹92.0 cr a year
- **Evidence:** in the 5 costliest hexagons (`88608b54b7fffff`, `88608b54b3fffff`, `88608b54b1fffff`, `88608b5483fffff`, `88608b4659fffff`), an average of 12 of 20 job sites have no transit at 00:30, while suburban trains run until about 01:00
- **Addresses:** ₹42.0 cr a year of night-commute cost for ≈8,673 night-shift workers (46% of the ward's night-commute line)

### 3. Run Metro Line 7 later at night

- **Problem it fixes:** ⏱️ the Metro stops well before the suburban trains
- **Evidence:** Metro Line 7 serves this ward and its last trains run at about 23:00 in our timetable, against about 01:00 for suburban trains, so trips at 00:30 fall back to buses, autos or long walks
- **Addresses:** part of the ₹92.0 cr night-commute line; the exact share needs a timetable run with later service

### 4. Night shuttle run with Hiranandani Gardens (Powai)

- **Problem it fixes:** ⏱️ night-shift staff can't reach a major nearby employer
- **Evidence:** Hiranandani Gardens (Powai) is 5 km away, yet has no transit at 00:30 from 18 of this ward's 34 hexagons; the auto costs ₹140–211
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
