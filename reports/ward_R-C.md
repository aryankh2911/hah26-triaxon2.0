# Ward report card: R-Central · Borivali

*The Invisible Bill · generated 2026-11-30 from the team's pipeline outputs*

**Invisible bill so far: ₹230.8 cr a year** from the line items available, for 562,164 residents across 72 hexagons. **Incomplete:** only 0 of 72 hexagons have all three line items yet, so the real total is higher.

| Line item | ₹ per year | Status |
|---|---|---|
| 💰 Fiscal shortfall | ₹30.1 cr | calibrated to BMC FY2024-25 collections |
| 🚧 Repeat digging | ₹0.0 cr | not yet available for 72 of 72 hexagons |
| ⏱️ Night commute | ₹200.7 cr | not yet available for 39 of 72 hexagons |

At 00:30, **93% of home-to-job trips** from this ward have no public transport within 3 hours.

## Five worst hexagons

| Hexagon | Score | Bill / yr | Stays in worst quarter* | Main reasons |
|---|---|---|---|---|
| `88608b4431fffff` | 100 | — | 100% | ⏱️ No transit at 00:30 to 29 of 29 job sites, e.g. CSMIA Terminal 2 (Sahar): ₹459 auto instead |
| `88608b4425fffff` | 95 | — | 100% | ⏱️ No transit at 00:30 to 28 of 29 job sites, e.g. CSMIA Terminal 2 (Sahar): ₹482 auto instead |
| `88608b459dfffff` | 93 | — | 100% | 💰 Earns ≈ ₹13L property tax per lane-km of road it needs, 0.3× the demo-area median |
| `88608b45d1fffff` | 90 | — | 100% | 💰 Earns ≈ ₹18L property tax per lane-km of road it needs, 0.4× the demo-area median |
| `88608b45d3fffff` | 88 | — | 100% | 💰 Earns ≈ ₹19L property tax per lane-km of road it needs, 0.4× the demo-area median |

*Share of 2,000 random weightings of the real layers under which the hexagon stays in the worst quarter.

## What if the informal housing is redeveloped?

Rehab flats (300 sq ft) are exempt from property tax, so they add **₹0**. The developer's sale flats would add about **₹23.1 cr a year**, against a fiscal shortfall of ₹30.1 cr.

## Solutions

Each fix answers a cost measured above, ranked by the ₹ of this ward's bill it addresses. "Addresses" is the cost the fix targets, not a guaranteed saving.

### 1. 00:30 feeder buses from the worst hexagons to the nearest late-running rail station

- **Problem it fixes:** ⏱️ night commute cost of ₹200.7 cr a year
- **Evidence:** in the 5 costliest hexagons (`88608b4733fffff`, `88608b4735fffff`, `88608b473bfffff`, `88608b4717fffff`, `88608b455bfffff`), an average of 25 of 29 job sites have no transit at 00:30, while suburban trains run until about 01:00
- **Addresses:** ₹71.9 cr a year of night-commute cost for ≈5,643 night-shift workers (36% of the ward's night-commute line)

### 2. Redevelop with a bigger sale and commercial share

- **Problem it fixes:** 💰 informal housing pays little or no property tax
- **Evidence:** rehab flats are 300 sq ft and exempt, so they add ₹0; the most informal hexagon (`88608b4735fffff`) has 22 ha of informal floor space
- **Addresses:** ≈₹23.1 cr a year from developer sale flats (range ₹16.8 cr–₹29.4 cr), 77% of the shortfall; more sale or commercial floor space raises this

### 3. Night shuttle run with Infinity IT Park (Malad E)

- **Problem it fixes:** ⏱️ night-shift staff can't reach a major nearby employer
- **Evidence:** Infinity IT Park (Malad E) is 7 km away, yet has no transit at 00:30 from 41 of this ward's 72 hexagons; the auto costs ₹101–376
- **Addresses:** the commute of that employer's night staff living in those 41 hexagons

## Data notes

- Fiscal: Google Open Buildings footprints, Ready Reckoner ranges, SRA slum clusters, calibrated to BMC ward collections.
- Transit: community GTFS feeds (suburban rail, Metro, BEST), routed at 05:00, 11:00 and 00:30.
- Population: MCGM ward totals split by Census 2011 slum share over informal vs formal floor area.
- Still sample: nothing.
