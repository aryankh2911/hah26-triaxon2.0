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

## Suggested first action

Tax base first: start property-tax recovery and redevelopment where tax per lane-km is lowest.

## Data notes

- Fiscal: Google Open Buildings footprints, Ready Reckoner ranges, SRA slum clusters, calibrated to BMC ward collections.
- Transit: community GTFS feeds (suburban rail, Metro, BEST), routed at 05:00, 11:00 and 00:30.
- Population: MCGM ward totals split by Census 2011 slum share over informal vs formal floor area.
- Still sample: dig.
