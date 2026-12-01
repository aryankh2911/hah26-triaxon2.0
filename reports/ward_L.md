# Ward report card: L · Kurla

*The Invisible Bill · generated 2026-12-01 from the team's pipeline outputs*

**Invisible bill: ₹125.4 cr a year**, about ₹1,329 per resident, for 943,701 residents across 25 hexagons.

| Line item | ₹ per year | Status |
|---|---|---|
| 💰 Fiscal shortfall | ₹51.4 cr | calibrated to BMC FY2024-25 collections |
| 🚧 Repeat digging | ₹17.7 cr | simulated permits on real roads; on record: 34 roads in BMC tender E-322; waterlogging at Bail Bazar, Kurla; LBS Road, Kurla (West); Saki Naka junction |
| ⏱️ Night commute | ₹56.3 cr | assumes 3% night-shift share (range 1–5%) |

At 00:30, **18% of home-to-job trips** from this ward have no public transport within 3 hours.

## Five worst hexagons

| Hexagon | Score | Bill / yr | Stays in worst quarter* | Main reasons |
|---|---|---|---|---|
| `88608b54c3fffff` | 60 | ₹18.2 cr | 21% | 🚧 90 Feet Road: dug 2 times in 50 days (BMC Roads · Mahanagar Gas). Merging saves ₹5.87 cr and 20 closure days; 💰 Earns ≈ ₹24L property tax per lane-km of road it needs, 0.5× the demo-area median; ⏱️ No transit at 00:30  |
| `88608b54cbfffff` | 59 | ₹16.4 cr | 13% | 🚧 1566 m of trench likely still open when the rain arrives on 31 May; 💰 Earns ≈ ₹17L property tax per lane-km of road it needs, 0.4× the demo-area median; ⏱️ No transit at 00:30 to 6 of 29 job sites, e.g. KEM Hospital (P |
| `88608b0b61fffff` | 55 | ₹15.4 cr | 17% | 🚧 LBS Marg: dug 6 times in 113 days (Adani Electricity · BMC Hydraulic Engineer · Mahanagar Gas · Telecom fibre). Merging saves ₹12.12 cr and 170 closure days; 💰 Earns ≈ ₹34L property tax per lane-km of road it needs, 0. |
| `88608b5693fffff` | 54 | ₹10.0 cr | 14% | 🚧 Bhiva Bapu Magre Marg: dug 6 times in 112 days (Adani Electricity · BMC Roads · Mahanagar Gas · Telecom fibre). Merging saves ₹1.27 cr and 178 closure days; 💰 Earns ≈ ₹27L property tax per lane-km of road it needs, 0.6 |
| `88608b54d9fffff` | 50 | ₹4.7 cr | 0% | 🚧 90 Feet Road: dug 2 times in 50 days (BMC Roads · Mahanagar Gas). Merging saves ₹5.87 cr and 20 closure days; 💰 Earns ≈ ₹43L property tax per lane-km of road it needs, 0.9× the demo-area median; ⏱️ No transit at 00:30  |

*Share of 2,000 random weightings of the real layers under which the hexagon stays in the worst quarter.

## What if the informal housing is redeveloped?

Rehab flats (300 sq ft) are exempt from property tax, so they add **₹0**. The developer's sale flats would add about **₹67.8 cr a year**, against a fiscal shortfall of ₹51.4 cr.

## Solutions

Each fix answers a cost measured above, ranked by the ₹ of this ward's bill it addresses. "Addresses" is the cost the fix targets, not a guaranteed saving.

### 1. Recover unpaid property tax

- **Problem it fixes:** 💰 fiscal shortfall of ₹51.4 cr a year
- **Evidence:** this ward has ₹364.52 cr of unpaid property tax (one-time), equal to 7.1 years of its shortfall
- **Addresses:** a one-time ₹364.52 cr from money already owed (no new policy needed); stronger collection keeps the yearly ₹51.4 cr gap from growing

### 2. Redevelop with a bigger sale and commercial share

- **Problem it fixes:** 💰 informal housing pays little or no property tax
- **Evidence:** rehab flats are 300 sq ft and exempt, so they add ₹0; the most informal hexagon (`88608b54c3fffff`) has 77 ha of informal floor space
- **Addresses:** ≈₹67.8 cr a year from developer sale flats (range ₹49.3 cr–₹86.3 cr), more than the whole ₹51.4 cr shortfall; more sale or commercial floor space raises this

### 3. 00:30 feeder buses from the worst hexagons to the nearest late-running rail station

- **Problem it fixes:** ⏱️ night commute cost of ₹56.3 cr a year
- **Evidence:** in the 5 costliest hexagons (`88608b54c3fffff`, `88608b54cbfffff`, `88608b54c1fffff`, `88608b54ddfffff`, `88608b56b7fffff`), an average of 7 of 29 job sites have no transit at 00:30, while suburban trains run until about 01:00
- **Addresses:** ₹33.7 cr a year of night-commute cost for ≈13,205 night-shift workers (60% of the ward's night-commute line)

### 4. Merge overlapping roadworks into one dig

- **Problem it fixes:** 🚧 repeat digging worth ₹17.7 cr a year
- **Evidence:** overlapping roadwork clusters from the dig-once layer
- **Addresses:** up to ₹17.7 cr a year

### 5. Assess shops and workshops inside informal areas

- **Problem it fixes:** 💰 untaxed floor space in informal areas
- **Evidence:** 32% of this ward's floor space is informal; the ≤500 sq ft exemption covers homes, not businesses
- **Addresses:** not estimated (our data can't separate shops from homes inside slum clusters)

### 6. Night shuttle run with Sion Hospital (LTMGH)

- **Problem it fixes:** ⏱️ night-shift staff can't reach a major nearby employer
- **Evidence:** Sion Hospital (LTMGH) is 6 km away, yet has no transit at 00:30 from 10 of this ward's 25 hexagons; the auto costs ₹194–293
- **Addresses:** the commute of that employer's night staff living in those 10 hexagons

## Data notes

- Fiscal: Google Open Buildings footprints, Ready Reckoner ranges, SRA slum clusters, calibrated to BMC ward collections.
- Transit: community GTFS feeds (suburban rail, Metro, BEST), routed at 05:00, 11:00 and 00:30.
- Population: MCGM ward totals split by Census 2011 slum share over informal vs formal floor area.
- Still sample: nothing.
