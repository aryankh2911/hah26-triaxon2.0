# Ward report card: S · Bhandup / Kanjurmarg

*The Invisible Bill · generated 2026-12-01 from the team's pipeline outputs*

**Invisible bill so far: ₹192.9 cr a year** from the line items available, for 743,783 residents across 46 hexagons. **Incomplete:** only 0 of 46 hexagons have all three line items yet, so the real total is higher.

| Line item | ₹ per year | Status |
|---|---|---|
| 💰 Fiscal shortfall | ₹46.4 cr | calibrated to BMC FY2024-25 collections |
| 🚧 Repeat digging | ₹0.0 cr | not yet available for 46 of 46 hexagons; on record: 21 roads in BMC tender E-322; waterlogging at LBS Marg, Bhandup West |
| ⏱️ Night commute | ₹146.5 cr | not yet available for 5 of 46 hexagons |

At 00:30, **66% of home-to-job trips** from this ward have no public transport within 3 hours.

## Five worst hexagons

| Hexagon | Score | Bill / yr | Stays in worst quarter* | Main reasons |
|---|---|---|---|---|
| `88608b5467fffff` | 97 | — | 100% | 💰 Low confidence: nearly empty land (0% built up, about 5 residents); ⏱️ No transit at 00:30 to 29 of 29 job sites, e.g. NESCO IT Park (Goregaon E): ₹314 auto instead |
| `88608b5429fffff` | 87 | — | 96% | 💰 Low confidence: nearly empty land (0% built up, about 41 residents); ⏱️ No transit at 00:30 to 23 of 29 job sites, e.g. Bandra Kurla Complex: ₹334 auto instead |
| `88608b5463fffff` | 79 | — | 89% | ⏱️ No transit at 00:30 to 23 of 29 job sites, e.g. Bandra Kurla Complex: ₹330 auto instead |
| `88608b542dfffff` | 76 | — | 64% | 💰 Low confidence: nearly empty land (1% built up, about 644 residents); ⏱️ No transit at 00:30 to 22 of 29 job sites, e.g. Cooper Hospital (Juhu): ₹372 auto instead |
| `88608b5437fffff` | 75 | — | 70% | 💰 Earns ≈ ₹14L property tax per lane-km of road it needs, 0.3× the demo-area median; ⏱️ No transit at 00:30 to 22 of 29 job sites, e.g. Kokilaben Hospital (Andheri W): ₹293 auto instead |

*Share of 2,000 random weightings of the real layers under which the hexagon stays in the worst quarter.

## What if the informal housing is redeveloped?

Rehab flats (300 sq ft) are exempt from property tax, so they add **₹0**. The developer's sale flats would add about **₹97.7 cr a year**, against a fiscal shortfall of ₹46.4 cr.

## Solutions

Each fix answers a cost measured above, ranked by the ₹ of this ward's bill it addresses. "Addresses" is the cost the fix targets, not a guaranteed saving.

### 1. Redevelop with a bigger sale and commercial share

- **Problem it fixes:** 💰 informal housing pays little or no property tax
- **Evidence:** rehab flats are 300 sq ft and exempt, so they add ₹0; the most informal hexagon (`88608b55c1fffff`) has 64 ha of informal floor space
- **Addresses:** ≈₹97.7 cr a year from developer sale flats (range ₹71.1 cr–₹124.4 cr), more than the whole ₹46.4 cr shortfall; more sale or commercial floor space raises this

### 2. 00:30 feeder buses from the worst hexagons to the nearest late-running rail station

- **Problem it fixes:** ⏱️ night commute cost of ₹146.5 cr a year
- **Evidence:** in the 5 costliest hexagons (`88608b55c1fffff`, `88608b5435fffff`, `88608b55c5fffff`, `88608b55c9fffff`, `88608b55cbfffff`), an average of 22 of 29 job sites have no transit at 00:30, while suburban trains run until about 01:00
- **Addresses:** ₹52.8 cr a year of night-commute cost for ≈6,533 night-shift workers (36% of the ward's night-commute line)

### 3. Assess shops and workshops inside informal areas

- **Problem it fixes:** 💰 untaxed floor space in informal areas
- **Evidence:** 39% of this ward's floor space is informal; the ≤500 sq ft exemption covers homes, not businesses
- **Addresses:** not estimated (our data can't separate shops from homes inside slum clusters)

### 4. Night shuttle run with CSMIA Terminal 2 (Sahar)

- **Problem it fixes:** ⏱️ night-shift staff can't reach a major nearby employer
- **Evidence:** CSMIA Terminal 2 (Sahar) is 7 km away, yet has no transit at 00:30 from 38 of this ward's 46 hexagons; the auto costs ₹126–288
- **Addresses:** the commute of that employer's night staff living in those 38 hexagons

## Data notes

- Fiscal: Google Open Buildings footprints, Ready Reckoner ranges, SRA slum clusters, calibrated to BMC ward collections.
- Transit: community GTFS feeds (suburban rail, Metro, BEST), routed at 05:00, 11:00 and 00:30.
- Population: MCGM ward totals split by Census 2011 slum share over informal vs formal floor area.
- Still sample: nothing.
