# Ward report card: P-North · Malad / Malvani

*The Invisible Bill · generated 2026-11-30 from the team's pipeline outputs*

**Invisible bill so far: ₹337.4 cr a year** from the line items available, for 941,365 residents across 67 hexagons. **Incomplete:** only 0 of 67 hexagons have all three line items yet, so the real total is higher.

| Line item | ₹ per year | Status |
|---|---|---|
| 💰 Fiscal shortfall | ₹92.2 cr | calibrated to BMC FY2024-25 collections |
| 🚧 Repeat digging | ₹0.0 cr | not yet available for 67 of 67 hexagons; on record: 77 roads in BMC tender W-414; waterlogging at Malad subway |
| ⏱️ Night commute | ₹245.2 cr | not yet available for 17 of 67 hexagons |

At 00:30, **85% of home-to-job trips** from this ward have no public transport within 3 hours.

## Five worst hexagons

| Hexagon | Score | Bill / yr | Stays in worst quarter* | Main reasons |
|---|---|---|---|---|
| `88608b44ebfffff` | 94 | — | 100% | 💰 Earns ≈ ₹11L property tax per lane-km of road it needs, 0.2× the demo-area median |
| `88608b441bfffff` | 94 | — | 100% | 💰 Earns ≈ ₹9L property tax per lane-km of road it needs, 0.2× the demo-area median; ⏱️ No transit at 00:30 to 29 of 29 job sites, e.g. CSMIA Terminal 2 (Sahar): ₹390 auto instead |
| `88608b443bfffff` | 93 | — | 100% | ⏱️ No transit at 00:30 to 29 of 29 job sites, e.g. CSMIA Terminal 2 (Sahar): ₹443 auto instead |
| `88608b44e3fffff` | 92 | — | 100% | 💰 Earns ≈ ₹14L property tax per lane-km of road it needs, 0.3× the demo-area median |
| `88608b4687fffff` | 92 | — | 100% | 💰 Earns ≈ ₹8L property tax per lane-km of road it needs, 0.2× the demo-area median; ⏱️ No transit at 00:30 to 29 of 29 job sites, e.g. CSMIA Terminal 2 (Sahar): ₹335 auto instead |

*Share of 2,000 random weightings of the real layers under which the hexagon stays in the worst quarter.

## What if the informal housing is redeveloped?

Rehab flats (300 sq ft) are exempt from property tax, so they add **₹0**. The developer's sale flats would add about **₹47.6 cr a year**, against a fiscal shortfall of ₹92.2 cr.

## Solutions

Each fix answers a cost measured above, ranked by the ₹ of this ward's bill it addresses. "Addresses" is the cost the fix targets, not a guaranteed saving.

### 1. 00:30 feeder buses from the worst hexagons to the nearest late-running rail station

- **Problem it fixes:** ⏱️ night commute cost of ₹245.2 cr a year
- **Evidence:** in the 5 costliest hexagons (`88608b4629fffff`, `88608b4453fffff`, `88608b4443fffff`, `88608b4621fffff`, `88608b462dfffff`), an average of 22 of 29 job sites have no transit at 00:30, while suburban trains run until about 01:00
- **Addresses:** ₹88.2 cr a year of night-commute cost for ≈9,646 night-shift workers (36% of the ward's night-commute line)

### 2. Redevelop with a bigger sale and commercial share

- **Problem it fixes:** 💰 informal housing pays little or no property tax
- **Evidence:** rehab flats are 300 sq ft and exempt, so they add ₹0; the most informal hexagon (`88608b4443fffff`) has 39 ha of informal floor space
- **Addresses:** ≈₹47.6 cr a year from developer sale flats (range ₹34.6 cr–₹60.6 cr), 52% of the shortfall; more sale or commercial floor space raises this

### 3. Assess shops and workshops inside informal areas

- **Problem it fixes:** 💰 untaxed floor space in informal areas
- **Evidence:** 29% of this ward's floor space is informal; the ≤500 sq ft exemption covers homes, not businesses
- **Addresses:** not estimated (our data can't separate shops from homes inside slum clusters)

### 4. Run Metro Line 2A later at night

- **Problem it fixes:** ⏱️ the Metro stops well before the suburban trains
- **Evidence:** Metro Line 2A serves this ward and its last trains run at about 23:00 in our timetable, against about 01:00 for suburban trains, so trips at 00:30 fall back to buses, autos or long walks
- **Addresses:** part of the ₹245.2 cr night-commute line; the exact share needs a timetable run with later service

### 5. Night shuttle run with SEEPZ (Andheri E)

- **Problem it fixes:** ⏱️ night-shift staff can't reach a major nearby employer
- **Evidence:** SEEPZ (Andheri E) is 8 km away, yet has no transit at 00:30 from 65 of this ward's 67 hexagons; the auto costs ₹118–398
- **Addresses:** the commute of that employer's night staff living in those 65 hexagons

## Data notes

- Fiscal: Google Open Buildings footprints, Ready Reckoner ranges, SRA slum clusters, calibrated to BMC ward collections.
- Transit: community GTFS feeds (suburban rail, Metro, BEST), routed at 05:00, 11:00 and 00:30.
- Population: MCGM ward totals split by Census 2011 slum share over informal vs formal floor area.
- Still sample: nothing.
