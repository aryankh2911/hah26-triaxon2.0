# Ward report card: H-East · Bandra East / Santacruz East

*The Invisible Bill · generated 2026-12-01 from the team's pipeline outputs*

**Invisible bill: ₹41.1 cr a year**, about ₹705 per resident, for 582,856 residents across 20 hexagons.

| Line item | ₹ per year | Status |
|---|---|---|
| 💰 Fiscal shortfall | ₹7.7 cr | calibrated to BMC FY2024-25 collections |
| 🚧 Repeat digging | ₹6.0 cr | simulated permits on real roads; on record: 42 roads in BMC tender W-421; waterlogging at LBS Road, Kurla (West) |
| ⏱️ Night commute | ₹27.3 cr | assumes 3% night-shift share (range 1–5%) |

At 00:30, **15% of home-to-job trips** from this ward have no public transport within 3 hours.

## Five worst hexagons

| Hexagon | Score | Bill / yr | Stays in worst quarter* | Main reasons |
|---|---|---|---|---|
| `88608b0b6bfffff` | 36 | ₹4.4 cr | 5% | 🚧 LBS Marg: dug 6 times in 113 days (Adani Electricity · BMC Hydraulic Engineer · Mahanagar Gas · Telecom fibre). Merging saves ₹12.12 cr and 170 closure days; 💰 Earns ≈ ₹143L property tax per lane-km of road it needs, 2 |
| `88608b0b0bfffff` | 35 | ₹1.2 cr | 1% | 🚧 BKC Road: dug 2 times in 31 days (Adani Electricity · Telecom fibre). Merging saves ₹90.7 lakh and 7 closure days; 💰 Earns ≈ ₹118L property tax per lane-km of road it needs, 2.4× the demo-area median; ⏱️ No transit at  |
| `88608b0b35fffff` | 34 | ₹2.6 cr | 0% | 🚧 306 m of trench likely still open when the rain arrives on 31 May; 💰 Earns ≈ ₹65L property tax per lane-km of road it needs, 1.3× the demo-area median; ⏱️ No transit at 00:30 to 6 of 29 job sites, e.g. Hiranandani Gard |
| `88608b0b57fffff` | 33 | ₹0.4 cr | 0% | 💰 Earns ≈ ₹53L property tax per lane-km of road it needs, 1.1× the demo-area median; 🚧 BKC Road: dug 2 times in 31 days (Adani Electricity · Telecom fibre). Merging saves ₹90.7 lakh and 7 closure days; ⏱️ No transit at 0 |
| `88608b0b63fffff` | 32 | ₹1.3 cr | 0% | 🚧 Kanzul Iman Road: dug 2 times in 21 days (Mahanagar Gas · Telecom fibre). Merging saves ₹31.5 lakh and 10 closure days; 💰 Earns ≈ ₹147L property tax per lane-km of road it needs, 3.0× the demo-area median; ⏱️ No transi |

*Share of 2,000 random weightings of the real layers under which the hexagon stays in the worst quarter.

## What if the informal housing is redeveloped?

Rehab flats (300 sq ft) are exempt from property tax, so they add **₹0**. The developer's sale flats would add about **₹48.2 cr a year**, against a fiscal shortfall of ₹7.7 cr.

## Solutions

Each fix answers a cost measured above, ranked by the ₹ of this ward's bill it addresses. "Addresses" is the cost the fix targets, not a guaranteed saving.

### 1. Redevelop with a bigger sale and commercial share

- **Problem it fixes:** 💰 informal housing pays little or no property tax
- **Evidence:** rehab flats are 300 sq ft and exempt, so they add ₹0; the most informal hexagon (`88608b0b39fffff`) has 24 ha of informal floor space
- **Addresses:** ≈₹48.2 cr a year from developer sale flats (range ₹35.1 cr–₹61.4 cr), more than the whole ₹7.7 cr shortfall; more sale or commercial floor space raises this

### 2. 00:30 feeder buses from the worst hexagons to the nearest late-running rail station

- **Problem it fixes:** ⏱️ night commute cost of ₹27.3 cr a year
- **Evidence:** in the 5 costliest hexagons (`88608b0b39fffff`, `88608b0b03fffff`, `88608b0b23fffff`, `88608b0b35fffff`, `88608b0b2bfffff`), an average of 6 of 29 job sites have no transit at 00:30, while suburban trains run until about 01:00
- **Addresses:** ₹15.1 cr a year of night-commute cost for ≈8,084 night-shift workers (55% of the ward's night-commute line)

### 3. Merge overlapping roadworks into one dig

- **Problem it fixes:** 🚧 repeat digging worth ₹6.0 cr a year
- **Evidence:** overlapping roadwork clusters from the dig-once layer
- **Addresses:** up to ₹6.0 cr a year

### 4. Run Metro Line 3 (Aqua) later at night

- **Problem it fixes:** ⏱️ the Metro stops well before the suburban trains
- **Evidence:** Metro Line 3 (Aqua) serves this ward and its last trains run at about 22:30 in our timetable, against about 01:00 for suburban trains, so trips at 00:30 fall back to buses, autos or long walks
- **Addresses:** part of the ₹27.3 cr night-commute line; the exact share needs a timetable run with later service

### 5. Night shuttle run with SEEPZ (Andheri E)

- **Problem it fixes:** ⏱️ night-shift staff can't reach a major nearby employer
- **Evidence:** SEEPZ (Andheri E) is 7 km away, yet has no transit at 00:30 from 18 of this ward's 20 hexagons; the auto costs ₹157–267
- **Addresses:** the commute of that employer's night staff living in those 18 hexagons

## Data notes

- Fiscal: Google Open Buildings footprints, Ready Reckoner ranges, SRA slum clusters, calibrated to BMC ward collections.
- Transit: community GTFS feeds (suburban rail, Metro, BEST), routed at 05:00, 11:00 and 00:30.
- Population: MCGM ward totals split by Census 2011 slum share over informal vs formal floor area.
- Still sample: nothing.
