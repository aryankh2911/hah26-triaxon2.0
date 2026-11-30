"""Fiscal layer settings. Every number is an assumption with a note; replace with cited figures."""
from pathlib import Path

try:  # use the OS certificate store (antivirus/proxy re-signing TLS on some machines)
    import truststore
    truststore.inject_into_ssl()
except ImportError:
    pass

ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent
RAW = ROOT / "data" / "raw" / "fiscal"
INTERIM = ROOT / "data" / "interim" / "fiscal"
OUT = ROOT / "data" / "out"
WARDS_FILE = ROOT / "data" / "ref" / "demo_wards.geojson"
H3_RES = 8
USER_AGENT = "invisible-bill-hackathon/0.1"

# ---------------------------------------------------------------- roads
# Default total lanes when OSM has no `lanes` tag.
DEFAULT_LANES = {
    "motorway": 6, "trunk": 6, "primary": 4, "secondary": 4, "tertiary": 2,
    "unclassified": 2, "residential": 2, "living_street": 1, "service": 1, "road": 2,
}
# Annualised upkeep, INR lakh per lane-km per year.
# Derivation: BMC's 2023 concretisation contract was ₹6,080 crore (incl. 18% GST) for 397 km
# (Free Press Journal) ≈ ₹15.3 crore per road-km. ÷ ~4 lanes ≈ ₹3.8 crore per lane-km, over a
# ~25-year concrete-road life ≈ ₹15 lakh per lane-km per year for a major road. Minor roads are
# scaled down (assumption).
UPKEEP_LAKH_PER_LANE_KM = {
    "motorway": 18, "trunk": 18, "primary": 15, "secondary": 12, "tertiary": 10,
    "unclassified": 6, "residential": 6, "living_street": 4, "service": 3, "road": 6,
}
UPKEEP_SOURCE = ("BMC concretisation contract ₹6,080 cr / 397 km (freepressjournal.in, 2023) "
                 "≈ ₹15.3 cr/road-km, annualised over 25 yrs; minor-road scaling assumed")

# ---------------------------------------------------------------- buildings / property tax
# Default floors when OSM has no `building:levels` tag.
DEFAULT_LEVELS = {
    "apartments": 7, "residential": 4, "commercial": 6, "office": 8, "retail": 2, "hotel": 8,
    "industrial": 2, "warehouse": 1, "house": 2, "hut": 1, "shed": 1, "yes": 3,
}
DEFAULT_LEVELS_OTHER = 3
CARPET_TO_GROSS = 0.75  # BMC taxes carpet area; OSM gives gross footprint × floors

# Building use → property-tax class
USE_CLASS = {
    "commercial": "commercial", "office": "commercial", "retail": "commercial", "hotel": "commercial",
    "industrial": "industrial", "warehouse": "industrial",
}
# Effective annual property tax as a share of capital value (general tax + water/sewerage
# benefit + cesses). PLACEHOLDERS — replace with BMC's published rates.
EFFECTIVE_TAX_RATE = {"residential": 0.005, "commercial": 0.012, "industrial": 0.008}
# Commercial capital value relative to the residential Ready Reckoner rate (placeholder).
COMMERCIAL_RATE_MULT = 1.4
INDUSTRIAL_RATE_MULT = 0.8
# Flats ≤ 500 sq ft are exempt from property tax (since 2022). ~14.98 lakh units; BMC estimates the
# loss at ~₹400 cr/yr against ₹7,611 cr collected (FY26) → ≈ 5% of potential city-wide tax, and
# roughly 10% of the residential part. Applied as a cut to residential tax (assumption).
RESIDENTIAL_EXEMPT_TAX_SHARE = 0.10
# Floor area inside OSM-tagged informal settlements is treated as untaxed.
INFORMAL_TAXED_SHARE = 0.0

# Google Open Buildings has footprints but no heights. Floors come from OSM `building:levels`
# where an OSM building overlaps, else from footprint size (upper bound m², floors). PLACEHOLDER.
BUILDINGS_SOURCE = "open_buildings"  # or "osm"
FOOTPRINT_LEVELS = [(40, 1), (120, 2), (400, 4), (1500, 6), (float("inf"), 4)]
# Tiny footprints in Mumbai are overwhelmingly slum structures → treated as informal (untaxed).
SMALL_FOOTPRINT_INFORMAL_M2 = 40
# BMC's actual property-tax collection per ward, ₹ crore, FY 2024-25: the latest year with published figures
# for all three wards (Mumbai Property Exchange, citing BMC). Modelled tax in each ward is scaled to match.
# FY 2025-26 figures exist for K/E (₹719.23 cr) and H/E (₹577.78 cr) but not L, so FY25 is used for consistency.
# A ward set to None gets the average scale factor of the others ("inferred").
# ---------------------------------------------------------------- population (dasymetric)
# Ward totals: MCGM civic demographics table (portal.mcgm.gov.in, qlCivicDemographics; year not stated).
# Slum shares: MCGM Census 2011 FAQ (K/E 572,818 of 823,885; H/E 388,923 of 557,239). L has no figure found,
# so it uses the mean of the other two (inferred).
# Slum residents are spread over informal floor area, everyone else over formal residential floor area.
# Kontur Population was tried first and rejected: it saturates at ~31,000 people per hex in dense Mumbai.
WARD_POPULATION = {"K/E": 861_762, "H/E": 582_857, "L": 943_703,
                   # Expansion wards: Census 2011 totals (MCGM Census FAQ PDF). The MCGM civic-demographics
                   # table used above was not available for these wards; unify the source in a later PR.
                   "S": 743_783, "M/E": 807_720, "P/N": 941_366}
WARD_SLUM_SHARE = {"K/E": 572_818 / 823_885, "H/E": 388_923 / 557_239,
                   # L keeps its earlier inferred value (mean of K/E and H/E) so existing outputs don't move.
                   # Census 2011 says 758,108 / 902,225 (84%): correct it in a separate, reviewed PR.
                   "L": (572_818 / 823_885 + 388_923 / 557_239) / 2,
                   "S": 408_442 / 743_783, "M/E": 685_994 / 807_720, "P/N": 708_247 / 941_366}
POPULATION_SOURCE = ("MCGM civic demographics (ward totals) + Census 2011 slum shares, spread by "
                     "informal vs formal residential floor area")

WARD_TAX_COLLECTION_CR = {"K/E": 568.56, "H/E": 526.64, "L": 260.62,
                          "S": 330.80,    # published FY2024-25
                          "M/E": None,    # not published: inferred from the eastern-zone wards (L, S)
                          "P/N": None}    # not published: inferred from the western-zone wards (K/E, H/E)
# Calibration zones. A ward without its own figure uses the mean factor of the published wards in its zone,
# then is checked against BMC's FY2024-25 zone total less the published wards ("remainder").
WARD_ZONE = {"K/E": "western", "H/E": "western", "P/N": "western", "L": "eastern", "S": "eastern", "M/E": "eastern"}
ZONE_TOTAL_CR = {"western": 6198.05 - 1933.26 - 1218.79, "eastern": 1218.79}  # city − island − eastern
WARD_TAX_SOURCE = ("BMC FY2024-25 ward collections (mumbaipropertyexchange.com): K/E ₹568.56 cr, H/E ₹526.64 cr, "
                   "L ₹260.62 cr, S ₹330.80 cr; M/E and P/N inferred from their zone (taxtmi.com zone totals)")
TAX_SOURCE ="Placeholder effective rates on capital value; Ready Reckoner rates in property_rates.csv. VERIFY."
