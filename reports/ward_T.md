# Ward report card: T · Mulund

*The Invisible Bill · generated 2026-12-01 from the team's pipeline outputs*

**Invisible bill so far: ₹144.0 cr a year** from the line items available, for 341,459 residents across 62 hexagons. **Incomplete:** only 0 of 62 hexagons have all three line items yet, so the real total is higher.

| Line item | ₹ per year | Status |
|---|---|---|
| 💰 Fiscal shortfall | ₹44.2 cr | calibrated to BMC FY2024-25 collections |
| 🚧 Repeat digging | ₹0.0 cr | not yet available for 62 of 62 hexagons; on record: 51 roads in BMC tender E-322; waterlogging at LBS Marg, Mulund |
| ⏱️ Night commute | ₹99.7 cr | not yet available for 34 of 62 hexagons |

At 00:30, **91% of home-to-job trips** from this ward have no public transport within 3 hours.

## Five worst hexagons

| Hexagon | Score | Bill / yr | Stays in worst quarter* | Main reasons |
|---|---|---|---|---|
| `88608b5595fffff` | 99 | — | 100% | ⏱️ No transit at 00:30 to 28 of 29 job sites, e.g. Cooper Hospital (Juhu): ₹265 auto instead; 💰 Low confidence: roads but no buildings to tax here (a highway or open land) |
| `88608b55a1fffff` | 98 | — | 100% | 💰 Low confidence: roads but no buildings to tax here (a highway or open land) |
| `88608b5555fffff` | 98 | — | 100% | ⏱️ No transit at 00:30 to 28 of 29 job sites, e.g. Shatabdi Hospital (Kandivali): ₹392 auto instead |
| `88608b5585fffff` | 98 | — | 100% | 💰 Low confidence: nearly empty land (0% built up, about 2 residents) |
| `88608b4749fffff` | 98 | — | 100% | 💰 Low confidence: roads but no buildings to tax here (a highway or open land) |

*Share of 2,000 random weightings of the real layers under which the hexagon stays in the worst quarter.

## What if the informal housing is redeveloped?

Rehab flats (300 sq ft) are exempt from property tax, so they add **₹0**. The developer's sale flats would add about **₹7.8 cr a year**, against a fiscal shortfall of ₹44.2 cr.

## Solutions

Each fix answers a cost measured above, ranked by the ₹ of this ward's bill it addresses. "Addresses" is the cost the fix targets, not a guaranteed saving.

### 1. 00:30 feeder buses from the worst hexagons to the nearest late-running rail station

- **Problem it fixes:** ⏱️ night commute cost of ₹99.7 cr a year
- **Evidence:** in the 5 costliest hexagons (`88608b5539fffff`, `88608b5511fffff`, `88608b5503fffff`, `88608b553bfffff`, `88608b5515fffff`), an average of 22 of 29 job sites have no transit at 00:30, while suburban trains run until about 01:00
- **Addresses:** ₹41.7 cr a year of night-commute cost for ≈4,182 night-shift workers (42% of the ward's night-commute line)

### 2. Redevelop with a bigger sale and commercial share

- **Problem it fixes:** 💰 informal housing pays little or no property tax
- **Evidence:** rehab flats are 300 sq ft and exempt, so they add ₹0; the most informal hexagon (`88608b5511fffff`) has 9 ha of informal floor space
- **Addresses:** ≈₹7.8 cr a year from developer sale flats (range ₹5.6 cr–₹9.9 cr), 18% of the shortfall; more sale or commercial floor space raises this

### 3. Night shuttle run with Infinity IT Park (Malad E)

- **Problem it fixes:** ⏱️ night-shift staff can't reach a major nearby employer
- **Evidence:** Infinity IT Park (Malad E) is 5 km away, yet has no transit at 00:30 from 61 of this ward's 62 hexagons; the auto costs ₹57–294
- **Addresses:** the commute of that employer's night staff living in those 61 hexagons

## Data notes

- Fiscal: Google Open Buildings footprints, Ready Reckoner ranges, SRA slum clusters, calibrated to BMC ward collections.
- Transit: community GTFS feeds (suburban rail, Metro, BEST), routed at 05:00, 11:00 and 00:30.
- Population: MCGM ward totals split by Census 2011 slum share over informal vs formal floor area.
- Still sample: nothing.
