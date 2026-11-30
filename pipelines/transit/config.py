"""Shared settings for the transit pipeline. Every number here is an assumption; edit freely."""
from pathlib import Path

try:  # use the OS certificate store (needed on machines whose antivirus/proxy re-signs TLS)
    import truststore
    truststore.inject_into_ssl()
except ImportError:
    pass

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "data" / "raw" / "transit"
INTERIM = ROOT / "data" / "interim" / "transit"
OUT = ROOT / "data" / "out"
GTFS_DIR = INTERIM / "gtfs"
HERE = Path(__file__).resolve().parent

# Demo area: BMC wards K-East, H-East, L (approximate bbox until ward polygons are added).
# (south, west, north, east)
DEMO_BBOX = (19.045, 72.835, 19.145, 72.905)
# Region used for rail/metro lines and job sites (Greater Mumbai + near suburbs).
REGION_BBOX = (18.88, 72.75, 19.50, 73.25)
# Optional ward polygon file (GeoJSON). If present it replaces DEMO_BBOX for the hex grid.
WARDS_FILE = RAW / "demo_wards.geojson"

H3_RES = 8

OVERPASS_URL = "https://overpass-api.de/api/interpreter"
USER_AGENT = "invisible-bill-hackathon/0.1"

# Travel model assumptions
WALK_KMH = 4.5
WALK_CIRCUITY = 1.3          # street distance / straight-line distance
MAX_ACCESS_WALK_M = 1200     # hex centre -> first stop, last stop -> job site
MAX_TRANSFER_WALK_M = 400    # stop -> stop transfers
DWELL_MIN = 0.5              # per intermediate stop
MAX_TRIP_MIN = 180           # beyond this we call it unreachable by transit

# Auto-rickshaw fallback (Mumbai fares, Feb 2025 revision; verify)
AUTO_MIN_FARE = 26.0         # INR, covers first 1.5 km
AUTO_MIN_KM = 1.5
AUTO_PER_KM = 17.14          # INR per km after the minimum
AUTO_NIGHT_SURCHARGE = 0.25  # 00:00-05:00
AUTO_KMH = 22
ROAD_CIRCUITY = 1.35
TRAIN_FARE = 10.0            # INR, typical short second-class single

# Scenarios: minutes after midnight of the service day. 00:30 is written as 24:30.
SCENARIOS = {"early_0500": 5 * 60, "midday_1100": 11 * 60, "late_0030": 24 * 60 + 30}
BASELINE = "midday_1100"
