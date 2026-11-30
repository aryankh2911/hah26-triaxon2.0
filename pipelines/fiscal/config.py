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
# Derivation (VERIFY): BMC's 2023 concretisation contracts were reported at roughly ₹6,000 crore
# for ~400 km (≈ ₹15 crore per road-km). ÷ ~4 lanes ≈ ₹3.8 crore per lane-km, over a ~25-year
# life ≈ ₹15 lakh per lane-km per year for a major road. Minor roads are scaled down.
UPKEEP_LAKH_PER_LANE_KM = {
    "motorway": 18, "trunk": 18, "primary": 15, "secondary": 12, "tertiary": 10,
    "unclassified": 6, "residential": 6, "living_street": 4, "service": 3, "road": 6,
}
UPKEEP_SOURCE = "Derived from reported BMC concretisation contract values (~₹15 cr/road-km, 25-yr life). VERIFY."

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
# Floor area inside OSM-tagged informal settlements is treated as untaxed.
INFORMAL_TAXED_SHARE = 0.0

# Google Open Buildings has footprints but no heights. Floors come from OSM `building:levels`
# where an OSM building overlaps, else from footprint size (upper bound m², floors). PLACEHOLDER.
BUILDINGS_SOURCE = "open_buildings"  # or "osm"
FOOTPRINT_LEVELS = [(40, 1), (120, 2), (400, 4), (1500, 6), (float("inf"), 4)]
# Tiny footprints in Mumbai are overwhelmingly slum structures → treated as informal (untaxed).
SMALL_FOOTPRINT_INFORMAL_M2 = 40
# BMC's actual annual property-tax collection per ward, ₹ crore (fill from BMC budget / ward data).
# When set, modelled tax in that ward is scaled to match, and reasons quote absolute ₹.
# Uncalibrated, the model overstates tax (≈₹40 cr/hex vs a city average near ₹1 cr/hex),
# mainly because the ≤500 sq ft exemption and low effective rates aren't modelled.
WARD_TAX_COLLECTION_CR = {"K/E": None, "H/E": None, "L": None}
TAX_SOURCE ="Placeholder effective rates on capital value; Ready Reckoner rates in property_rates.csv. VERIFY."
