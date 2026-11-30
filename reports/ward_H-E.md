# Ward report card: H-East · Bandra East / Santacruz East

*The Invisible Bill · generated 2026-11-30 from the team's pipeline outputs*

**Invisible bill: ₹76.0 cr a year**, about ₹1,303 per resident, for 582,856 residents across 20 hexagons.

| Line item | ₹ per year | Status |
|---|---|---|
| 💰 Fiscal shortfall | ₹43.4 cr | calibrated to BMC FY2024-25 ward collection |
| 🚧 Repeat digging | ₹5.5 cr | SAMPLE data |
| ⏱️ Night commute | ₹27.1 cr | assumes 3% night-shift share (range 1–5%) |

At 00:30, **18% of home-to-job trips** from this ward have no public transport within 3 hours.

## Five worst hexagons

| Hexagon | Score | Bill / yr | Stays in worst quarter* | Main reasons |
|---|---|---|---|---|
| `88608b0b07fffff` | 69 | ₹1.4 cr | 0% | ⏱️ No transit at 00:30 to 5 of 20 job sites, e.g. Hiranandani Hospital (Powai): ₹233 auto instead; 💰 Earns ≈ ₹79L property tax per lane-km of road it needs, 1.0× the demo-area median |
| `88608b0b57fffff` | 59 | ₹7.5 cr | 35% | 💰 Earns ≈ ₹48L property tax per lane-km of road it needs, 0.6× the demo-area median; ⏱️ No transit at 00:30 to 3 of 20 job sites, e.g. Hiranandani Hospital (Powai): ₹289 auto instead |
| `88608b0b2bfffff` | 51 | ₹3.4 cr | 0% | ⏱️ No transit at 00:30 to 5 of 20 job sites, e.g. Hiranandani Hospital (Powai): ₹208 auto instead; 💰 Earns ≈ ₹109L property tax per lane-km of road it needs, 1.4× the demo-area median |
| `88608b0b23fffff` | 51 | ₹2.5 cr | 0% | ⏱️ No transit at 00:30 to 5 of 20 job sites, e.g. Hiranandani Hospital (Powai): ₹207 auto instead; 💰 Earns ≈ ₹179L property tax per lane-km of road it needs, 2.2× the demo-area median |
| `88608b0b01fffff` | 50 | ₹2.5 cr | 0% | ⏱️ No transit at 00:30 to 5 of 20 job sites, e.g. Hiranandani Hospital (Powai): ₹238 auto instead; 💰 Earns ≈ ₹126L property tax per lane-km of road it needs, 1.6× the demo-area median |

*Share of 2,000 random weightings of the real layers under which the hexagon stays in the worst quarter.

## What if the informal housing is redeveloped?

Rehab flats (300 sq ft) are exempt from property tax, so they add **₹0**. The developer's sale flats would add about **₹49.0 cr a year**, against a fiscal shortfall of ₹43.4 cr.

## Suggested first action

Tax base first: start property-tax recovery and redevelopment where tax per lane-km is lowest.

## Data notes

- Fiscal: Google Open Buildings footprints, Ready Reckoner ranges, SRA slum clusters, calibrated to BMC ward collections.
- Transit: community GTFS feeds (suburban rail, Metro, BEST), routed at 05:00, 11:00 and 00:30.
- Population: MCGM ward totals split by Census 2011 slum share over informal vs formal floor area.
- Still sample: dig.
