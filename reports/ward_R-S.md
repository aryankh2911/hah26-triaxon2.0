# Ward report card: R-South · Kandivali / Charkop

*The Invisible Bill · generated 2026-12-01 from the team's pipeline outputs*

**Invisible bill so far: ₹221.6 cr a year** from the line items available, for 691,229 residents across 28 hexagons. **Incomplete:** only 0 of 28 hexagons have all three line items yet, so the real total is higher.

| Line item | ₹ per year | Status |
|---|---|---|
| 💰 Fiscal shortfall | ₹8.6 cr | calibrated to BMC FY2024-25 collections |
| 🚧 Repeat digging | ₹0.0 cr | not yet available for 28 of 28 hexagons |
| ⏱️ Night commute | ₹213.0 cr | not yet available for 3 of 28 hexagons |

At 00:30, **84% of home-to-job trips** from this ward have no public transport within 3 hours.

## Five worst hexagons

| Hexagon | Score | Bill / yr | Stays in worst quarter* | Main reasons |
|---|---|---|---|---|
| `88608b4709fffff` | 89 | — | 100% | ⏱️ No transit at 00:30 to 29 of 29 job sites, e.g. Cooper Hospital (Juhu): ₹364 auto instead; 💰 Low confidence: nearly empty land (0% built up, about 91 residents) |
| `88608b4755fffff` | 77 | — | 62% | ⏱️ No transit at 00:30 to 29 of 29 job sites, e.g. Cooper Hospital (Juhu): ₹337 auto instead; 💰 Earns ≈ ₹32L property tax per lane-km of road it needs, 0.7× the demo-area median |
| `88608b4751fffff` | 76 | — | 57% | ⏱️ No transit at 00:30 to 29 of 29 job sites, e.g. Cooper Hospital (Juhu): ₹311 auto instead; 💰 Earns ≈ ₹35L property tax per lane-km of road it needs, 0.7× the demo-area median |
| `88608b440dfffff` | 64 | — | 20% | ⏱️ No transit at 00:30 to 25 of 29 job sites, e.g. CSMIA Terminal 2 (Sahar): ₹394 auto instead; 💰 Earns ≈ ₹54L property tax per lane-km of road it needs, 1.1× the demo-area median |
| `88608b4625fffff` | 64 | — | 0% | ⏱️ No transit at 00:30 to 25 of 29 job sites, e.g. CSMIA Terminal 1 (Santacruz): ₹327 auto instead; 💰 Earns ≈ ₹48L property tax per lane-km of road it needs, 1.0× the demo-area median |

*Share of 2,000 random weightings of the real layers under which the hexagon stays in the worst quarter.

## What if the informal housing is redeveloped?

Rehab flats (300 sq ft) are exempt from property tax, so they add **₹0**. The developer's sale flats would add about **₹38.4 cr a year**, against a fiscal shortfall of ₹8.6 cr.

## Solutions

Each fix answers a cost measured above, ranked by the ₹ of this ward's bill it addresses. "Addresses" is the cost the fix targets, not a guaranteed saving.

### 1. 00:30 feeder buses from the worst hexagons to the nearest late-running rail station

- **Problem it fixes:** ⏱️ night commute cost of ₹213.0 cr a year
- **Evidence:** in the 5 costliest hexagons (`88608b4409fffff`, `88608b4757fffff`, `88608b4753fffff`, `88608b440dfffff`, `88608b4625fffff`), an average of 23 of 29 job sites have no transit at 00:30, while suburban trains run until about 01:00
- **Addresses:** ₹97.3 cr a year of night-commute cost for ≈9,632 night-shift workers (46% of the ward's night-commute line)

### 2. Redevelop with a bigger sale and commercial share

- **Problem it fixes:** 💰 informal housing pays little or no property tax
- **Evidence:** rehab flats are 300 sq ft and exempt, so they add ₹0; the most informal hexagon (`88608b4409fffff`) has 45 ha of informal floor space
- **Addresses:** ≈₹38.4 cr a year from developer sale flats (range ₹27.9 cr–₹48.9 cr), more than the whole ₹8.6 cr shortfall; more sale or commercial floor space raises this

### 3. Assess shops and workshops inside informal areas

- **Problem it fixes:** 💰 untaxed floor space in informal areas
- **Evidence:** 21% of this ward's floor space is informal; the ≤500 sq ft exemption covers homes, not businesses
- **Addresses:** not estimated (our data can't separate shops from homes inside slum clusters)

### 4. Night shuttle run with NESCO IT Park (Goregaon E)

- **Problem it fixes:** ⏱️ night-shift staff can't reach a major nearby employer
- **Evidence:** NESCO IT Park (Goregaon E) is 6 km away, yet has no transit at 00:30 from 23 of this ward's 28 hexagons; the auto costs ₹135–237
- **Addresses:** the commute of that employer's night staff living in those 23 hexagons

## Data notes

- Fiscal: Google Open Buildings footprints, Ready Reckoner ranges, SRA slum clusters, calibrated to BMC ward collections.
- Transit: community GTFS feeds (suburban rail, Metro, BEST), routed at 05:00, 11:00 and 00:30.
- Population: MCGM ward totals split by Census 2011 slum share over informal vs formal floor area.
- Still sample: nothing.
