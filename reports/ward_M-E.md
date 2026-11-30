# Ward report card: M-East · Govandi / Mankhurd

*The Invisible Bill · generated 2026-11-30 from the team's pipeline outputs*

**Invisible bill so far: ₹307.3 cr a year** from the line items available, for 807,721 residents across 47 hexagons. **Incomplete:** only 0 of 47 hexagons have all three line items yet, so the real total is higher.

| Line item | ₹ per year | Status |
|---|---|---|
| 💰 Fiscal shortfall | ₹150.3 cr | calibrated to BMC FY2024-25 collections |
| 🚧 Repeat digging | ₹0.0 cr | not yet available for 47 of 47 hexagons; on record: 64 roads in BMC tender E-322; waterlogging at Baiganwadi, Govandi; Maharashtra Nagar subway, Mankhurd; Rafiq Nagar, Govandi |
| ⏱️ Night commute | ₹156.9 cr | not yet available for 5 of 47 hexagons |

At 00:30, **72% of home-to-job trips** from this ward have no public transport within 3 hours.

## Five worst hexagons

| Hexagon | Score | Bill / yr | Stays in worst quarter* | Main reasons |
|---|---|---|---|---|
| `88608b191bfffff` | 99 | — | 100% | ⏱️ No transit at 00:30 to 29 of 29 job sites, e.g. ITC Maratha (Sahar): ₹348 auto instead |
| `88608b1827fffff` | 99 | — | 100% | ⏱️ No transit at 00:30 to 29 of 29 job sites, e.g. ITC Maratha (Sahar): ₹364 auto instead |
| `88608b1917fffff` | 94 | — | 100% | ⏱️ No transit at 00:30 to 29 of 29 job sites, e.g. Hiranandani Gardens (Powai): ₹316 auto instead |
| `88608b1913fffff` | 94 | — | 100% | ⏱️ No transit at 00:30 to 29 of 29 job sites, e.g. ITC Maratha (Sahar): ₹323 auto instead |
| `88608b56ebfffff` | 92 | — | 100% | 💰 Earns ≈ ₹4L property tax per lane-km of road it needs, 0.1× the demo-area median; ⏱️ No transit at 00:30 to 27 of 29 job sites, e.g. Holy Spirit Hospital (Andheri E): ₹265 auto instead |

*Share of 2,000 random weightings of the real layers under which the hexagon stays in the worst quarter.

## What if the informal housing is redeveloped?

Rehab flats (300 sq ft) are exempt from property tax, so they add **₹0**. The developer's sale flats would add about **₹14.4 cr a year**, against a fiscal shortfall of ₹150.3 cr.

## Solutions

Each fix answers a cost measured above, ranked by the ₹ of this ward's bill it addresses. "Addresses" is the cost the fix targets, not a guaranteed saving.

### 1. 00:30 feeder buses from the worst hexagons to the nearest late-running rail station

- **Problem it fixes:** ⏱️ night commute cost of ₹156.9 cr a year
- **Evidence:** in the 5 costliest hexagons (`88608b56c7fffff`, `88608b56cdfffff`, `88608b56d5fffff`, `88608b1929fffff`, `88608b1927fffff`), an average of 18 of 29 job sites have no transit at 00:30, while suburban trains run until about 01:00
- **Addresses:** ₹75.3 cr a year of night-commute cost for ≈11,177 night-shift workers (48% of the ward's night-commute line)

### 2. Redevelop with a bigger sale and commercial share

- **Problem it fixes:** 💰 informal housing pays little or no property tax
- **Evidence:** rehab flats are 300 sq ft and exempt, so they add ₹0; the most informal hexagon (`88608b56d5fffff`) has 36 ha of informal floor space
- **Addresses:** ≈₹14.4 cr a year from developer sale flats (range ₹10.5 cr–₹18.3 cr), 10% of the shortfall; more sale or commercial floor space raises this

### 3. Assess shops and workshops inside informal areas

- **Problem it fixes:** 💰 untaxed floor space in informal areas
- **Evidence:** 27% of this ward's floor space is informal; the ≤500 sq ft exemption covers homes, not businesses
- **Addresses:** not estimated (our data can't separate shops from homes inside slum clusters)

### 4. Run Metro Line 2B later at night

- **Problem it fixes:** ⏱️ the Metro stops well before the suburban trains
- **Evidence:** Metro Line 2B serves this ward and its last trains run at about 22:30 in our timetable, against about 01:00 for suburban trains, so trips at 00:30 fall back to buses, autos or long walks
- **Addresses:** part of the ₹156.9 cr night-commute line; the exact share needs a timetable run with later service

### 5. Night shuttle run with Bandra Kurla Complex

- **Problem it fixes:** ⏱️ night-shift staff can't reach a major nearby employer
- **Evidence:** Bandra Kurla Complex is 7 km away, yet has no transit at 00:30 from 19 of this ward's 47 hexagons; the auto costs ₹154–275
- **Addresses:** the commute of that employer's night staff living in those 19 hexagons

## Data notes

- Fiscal: Google Open Buildings footprints, Ready Reckoner ranges, SRA slum clusters, calibrated to BMC ward collections.
- Transit: community GTFS feeds (suburban rail, Metro, BEST), routed at 05:00, 11:00 and 00:30.
- Population: MCGM ward totals split by Census 2011 slum share over informal vs formal floor area.
- Still sample: nothing.
