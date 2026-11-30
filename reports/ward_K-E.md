# Ward report card: K-East · Andheri East

*The Invisible Bill · generated 2026-11-30 from the team's pipeline outputs*

**Invisible bill: ₹100.3 cr a year**, about ₹1,164 per resident, for 861,760 residents across 34 hexagons.

| Line item | ₹ per year | Status |
|---|---|---|
| 💰 Fiscal shortfall | ₹11.7 cr | calibrated to BMC FY2024-25 collections |
| 🚧 Repeat digging | ₹3.6 cr | simulated permits on real roads; on record: 82 roads in BMC tender W-421; waterlogging at Bail Bazar, Kurla; J B Nagar, Andheri-Kurla Road; Marol Naka, Andheri-Kurla Road |
| ⏱️ Night commute | ₹85.0 cr | assumes 3% night-shift share (range 1–5%) |

At 00:30, **32% of home-to-job trips** from this ward have no public transport within 3 hours.

## Five worst hexagons

| Hexagon | Score | Bill / yr | Stays in worst quarter* | Main reasons |
|---|---|---|---|---|
| `88608b54b3fffff` | 57 | ₹10.5 cr | 11% | 🚧 Jijamata Road was concreted Apr 2026; Telecom fibre digs it up 7 months later; ⏱️ No transit at 00:30 to 20 of 29 job sites, e.g. Rajawadi Hospital (Ghatkopar): ₹209 auto instead; 💰 Earns ≈ ₹73L property tax per lane-k |
| `88608b54abfffff` | 54 | ₹3.5 cr | 0% | 💰 Earns ≈ ₹28L property tax per lane-km of road it needs, 0.6× the demo-area median; 🚧 Adani Electricity dig on Adi Sankaracharya Marg is 0 m from a mapped trunk water pipeline; ⏱️ No transit at 00:30 to 10 of 29 job sit |
| `88608b4659fffff` | 53 | ₹8.1 cr | 0% | 🚧 Service Road was concreted Jan 2026; Adani Electricity digs it up 9 months later; 💰 Earns ≈ ₹39L property tax per lane-km of road it needs, 0.8× the demo-area median; ⏱️ No transit at 00:30 to 6 of 29 job sites, e.g. S |
| `88608b54b1fffff` | 52 | ₹7.5 cr | 0% | 🚧 Lane off MHB Colony Rd: dug 4 times in 124 days (Adani Electricity · Mahanagar Gas). Merging saves ₹30.4 lakh and 100 closure days; ⏱️ No transit at 00:30 to 20 of 29 job sites, e.g. Bandra Kurla Complex: ₹205 auto ins |
| `88608b548bfffff` | 50 | ₹4.9 cr | 12% | 🚧 Andheri-Kurla Road: dug 5 times in 112 days (BMC Hydraulic Engineer · Mahanagar Gas · MMRDA Metro utility diversion · Telecom fibre). Merging saves ₹2.07 cr and 197 closure days; 💰 Earns ≈ ₹78L property tax per lane-km |

*Share of 2,000 random weightings of the real layers under which the hexagon stays in the worst quarter.

## What if the informal housing is redeveloped?

Rehab flats (300 sq ft) are exempt from property tax, so they add **₹0**. The developer's sale flats would add about **₹63.5 cr a year**, against a fiscal shortfall of ₹11.7 cr.

## Solutions

Each fix answers a cost measured above, ranked by the ₹ of this ward's bill it addresses. "Addresses" is the cost the fix targets, not a guaranteed saving.

### 1. Redevelop with a bigger sale and commercial share

- **Problem it fixes:** 💰 informal housing pays little or no property tax
- **Evidence:** rehab flats are 300 sq ft and exempt, so they add ₹0; the most informal hexagon (`88608b4659fffff`) has 30 ha of informal floor space
- **Addresses:** ≈₹63.5 cr a year from developer sale flats (range ₹46.2 cr–₹80.8 cr), more than the whole ₹11.7 cr shortfall; more sale or commercial floor space raises this

### 2. 00:30 feeder buses from the worst hexagons to the nearest late-running rail station

- **Problem it fixes:** ⏱️ night commute cost of ₹85.0 cr a year
- **Evidence:** in the 5 costliest hexagons (`88608b54b7fffff`, `88608b54b3fffff`, `88608b54b1fffff`, `88608b4659fffff`, `88608b5483fffff`), an average of 15 of 29 job sites have no transit at 00:30, while suburban trains run until about 01:00
- **Addresses:** ₹38.2 cr a year of night-commute cost for ≈8,673 night-shift workers (45% of the ward's night-commute line)

### 3. Merge overlapping roadworks into one dig

- **Problem it fixes:** 🚧 repeat digging worth ₹3.6 cr a year
- **Evidence:** overlapping roadwork clusters from the dig-once layer
- **Addresses:** up to ₹3.6 cr a year

### 4. Run Metro Line 7 later at night

- **Problem it fixes:** ⏱️ the Metro stops well before the suburban trains
- **Evidence:** Metro Line 7 serves this ward and its last trains run at about 23:00 in our timetable, against about 01:00 for suburban trains, so trips at 00:30 fall back to buses, autos or long walks
- **Addresses:** part of the ₹85.0 cr night-commute line; the exact share needs a timetable run with later service

### 5. Night shuttle run with Hiranandani Gardens (Powai)

- **Problem it fixes:** ⏱️ night-shift staff can't reach a major nearby employer
- **Evidence:** Hiranandani Gardens (Powai) is 5 km away, yet has no transit at 00:30 from 18 of this ward's 34 hexagons; the auto costs ₹140–211
- **Addresses:** the commute of that employer's night staff living in those 18 hexagons

## Data notes

- Fiscal: Google Open Buildings footprints, Ready Reckoner ranges, SRA slum clusters, calibrated to BMC ward collections.
- Transit: community GTFS feeds (suburban rail, Metro, BEST), routed at 05:00, 11:00 and 00:30.
- Population: MCGM ward totals split by Census 2011 slum share over informal vs formal floor area.
- Still sample: nothing.
