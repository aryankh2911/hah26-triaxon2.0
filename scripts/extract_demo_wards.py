"""Cut the three demo wards out of Datameet's BMC_Wards.geojson.

Source: https://raw.githubusercontent.com/datameet/Municipal_Spatial_Data/master/Mumbai/BMC_Wards.geojson
Licence: CC BY-SA 2.5 India (Datameet). Keep the attribution in README.

Usage: python scripts/extract_demo_wards.py <path/to/BMC_Wards.geojson>
"""
import sys
from pathlib import Path

import geopandas as gpd
from shapely import force_2d

DEMO_WARDS = {
    "K/E": "K-East (Andheri E)",
    "H/E": "H-East (Bandra E / Santacruz E)",
    "L": "L (Kurla)",
    # Expansion (see the feasibility check in PR): strongest night-shift transit gaps among the candidate wards.
    "M/E": "M-East (Govandi / Mankhurd)",
    "S": "S (Bhandup / Kanjurmarg)",
    "P/N": "P-North (Malad / Malvani)",
    # Second round: also strong night gaps; large parts of T and R/C are Sanjay Gandhi National Park.
    "T": "T (Mulund)",
    "R/S": "R-South (Kandivali / Charkop)",
    "R/C": "R-Central (Borivali)",
}
OUT = Path(__file__).resolve().parents[1] / "data" / "ref" / "demo_wards.geojson"

g = gpd.read_file(sys.argv[1]).to_crs(4326)
g = g[g["name"].isin(DEMO_WARDS)].copy()
g["geometry"] = force_2d(g.geometry)
g["ward"] = g["name"]
g["label"] = g["name"].map(DEMO_WARDS)
OUT.parent.mkdir(parents=True, exist_ok=True)
g[["ward", "label", "geometry"]].to_file(OUT, driver="GeoJSON")
print(f"wrote {len(g)} wards -> {OUT}")
