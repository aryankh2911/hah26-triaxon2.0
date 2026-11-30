# Ward report card: L · Kurla

*The Invisible Bill · generated 2026-11-30 from the team's pipeline outputs*

**Invisible bill: ₹235.2 cr a year**, about ₹2,493 per resident, for 943,702 residents across 25 hexagons.

| Line item | ₹ per year | Status |
|---|---|---|
| 💰 Fiscal shortfall | ₹155.1 cr | calibrated to BMC FY2024-25 ward collection |
| 🚧 Repeat digging | ₹6.7 cr | SAMPLE data |
| ⏱️ Night commute | ₹73.4 cr | assumes 3% night-shift share (range 1–5%) |

At 00:30, **23% of home-to-job trips** from this ward have no public transport within 3 hours.

## Five worst hexagons

| Hexagon | Score | Bill / yr | Stays in worst quarter* | Main reasons |
|---|---|---|---|---|
| `88608b0b65fffff` | 81 | ₹10.1 cr | 100% | ⏱️ No transit at 00:30 to 9 of 20 job sites, e.g. Hinduja Hospital (Mahim): ₹199 auto instead; 💰 Earns ≈ ₹42L property tax per lane-km of road it needs, 0.5× the demo-area median |
| `88608b54c5fffff` | 77 | ₹3.3 cr | 81% | ⏱️ No transit at 00:30 to 14 of 20 job sites, e.g. Sion Hospital (LTMGH): ₹273 auto instead; 💰 Earns ≈ ₹68L property tax per lane-km of road it needs, 0.8× the demo-area median |
| `88608b54ebfffff` | 75 | ₹4.6 cr | 41% | 💰 Earns ≈ ₹55L property tax per lane-km of road it needs, 0.7× the demo-area median; ⏱️ No transit at 00:30 to 6 of 20 job sites, e.g. KEM Hospital (Parel): ₹411 auto instead |
| `88608b5485fffff` | 69 | ₹3.0 cr | 0% | ⏱️ No transit at 00:30 to 8 of 20 job sites, e.g. Tata Memorial Hospital (Parel): ₹407 auto instead; 💰 Earns ≈ ₹95L property tax per lane-km of road it needs, 1.2× the demo-area median |
| `88608b54c3fffff` | 69 | ₹27.8 cr | 75% | 💰 Earns ≈ ₹22L property tax per lane-km of road it needs, 0.3× the demo-area median; ⏱️ No transit at 00:30 to 6 of 20 job sites, e.g. KEM Hospital (Parel): ₹358 auto instead |

*Share of 2,000 random weightings of the real layers under which the hexagon stays in the worst quarter.

## What if the informal housing is redeveloped?

Rehab flats (300 sq ft) are exempt from property tax, so they add **₹0**. The developer's sale flats would add about **₹66.3 cr a year**, against a fiscal shortfall of ₹155.1 cr.

## Solutions

Each fix answers a cost measured above, ranked by the ₹ of this ward's bill it addresses. "Addresses" is the cost the fix targets, not a guaranteed saving.

### 1. Recover unpaid property tax

- **Problem it fixes:** 💰 fiscal shortfall of ₹155.1 cr a year
- **Evidence:** this ward has ₹364.52 cr of unpaid property tax (one-time), equal to 2.3 years of its shortfall
- **Addresses:** a one-time ₹364.52 cr from money already owed (no new policy needed); stronger collection keeps the yearly ₹155.1 cr gap from growing

### 2. Redevelop with a bigger sale and commercial share

- **Problem it fixes:** 💰 informal housing pays little or no property tax
- **Evidence:** rehab flats are 300 sq ft and exempt, so they add ₹0; the most informal hexagon (`88608b54c3fffff`) has 77 ha of informal floor space
- **Addresses:** ≈₹66.3 cr a year from developer sale flats (range ₹48.2 cr–₹84.3 cr), 43% of the shortfall; more sale or commercial floor space raises this

### 3. 00:30 feeder buses from the worst hexagons to the nearest late-running rail station

- **Problem it fixes:** ⏱️ night commute cost of ₹73.4 cr a year
- **Evidence:** in the 5 costliest hexagons (`88608b54c3fffff`, `88608b54cbfffff`, `88608b54c1fffff`, `88608b54ddfffff`, `88608b56b7fffff`), an average of 6 of 20 job sites have no transit at 00:30, while suburban trains run until about 01:00
- **Addresses:** ₹40.2 cr a year of night-commute cost for ≈11,705 night-shift workers (55% of the ward's night-commute line)

### 4. Assess shops and workshops inside informal areas

- **Problem it fixes:** 💰 untaxed floor space in informal areas
- **Evidence:** 32% of this ward's floor space is informal; the ≤500 sq ft exemption covers homes, not businesses
- **Addresses:** not estimated (our data can't separate shops from homes inside slum clusters)

### 5. Night shuttle run with Sion Hospital (LTMGH)

- **Problem it fixes:** ⏱️ night-shift staff can't reach a major nearby employer
- **Evidence:** Sion Hospital (LTMGH) is 6 km away, yet has no transit at 00:30 from 10 of this ward's 25 hexagons; the auto costs ₹194–293
- **Addresses:** the commute of that employer's night staff living in those 10 hexagons

### 6. One shared roadworks calendar, with digs finished before the monsoon ban

- **Problem it fixes:** 🚧 the same roads dug up by different agencies at different times
- **Evidence:** pending: the dig-once layer is still sample data
- **Addresses:** ₹ to be calculated once the real dig-once layer lands

## Data notes

- Fiscal: Google Open Buildings footprints, Ready Reckoner ranges, SRA slum clusters, calibrated to BMC ward collections.
- Transit: community GTFS feeds (suburban rail, Metro, BEST), routed at 05:00, 11:00 and 00:30.
- Population: MCGM ward totals split by Census 2011 slum share over informal vs formal floor area.
- Still sample: dig.
