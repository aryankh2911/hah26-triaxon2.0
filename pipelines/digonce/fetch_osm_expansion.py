"""Fetch real OSM inputs for the expansion wards, one ward at a time (no permits are generated).

Wards come from the shared data/ref/demo_wards.geojson (Datameet boundaries, nine wards); the three original wards are skipped. Per ward it saves the drive network,
POIs (schools, clinics, shops, bus stops), mapped pipelines and rail/metro lines under
data/raw/digonce/expansion/<ward>/. The walk network is skipped: it needs more memory than a laptop has
for these larger wards, so walking detours stay unavailable here until it is fetched on a bigger machine.

Usage: python fetch_osm_expansion.py [P/N S M/E ...]   (default: every ward in the file)
"""
import sys

import geopandas as gpd
import osmnx as ox

from config import HERE, METRIC_CRS, RAW

EXP_WARDS = HERE.parents[1] / "data" / "ref" / "demo_wards.geojson"
ORIGINAL = {"K/E", "H/E", "L"}
OUT = RAW / "expansion"
ox.settings.use_cache = True
ox.settings.cache_folder = str(RAW / "osmnx_cache")
ox.settings.log_console = False
ox.settings.requests_timeout = 180

LAYERS = {
    "schools": {"amenity": ["school", "college", "kindergarten"]},
    "health": {"amenity": ["hospital", "clinic", "doctors"], "healthcare": ["hospital", "clinic"]},
    "shops": {"shop": True, "amenity": ["marketplace", "restaurant", "cafe", "fast_food", "pharmacy", "bank"]},
    "bus_stops": {"highway": "bus_stop"},
    "pipelines": {"man_made": "pipeline"},
    "rail": {"railway": ["subway", "light_rail", "rail", "construction", "monorail"]},
    "named_places": {"highway": ["primary", "secondary", "tertiary", "trunk"], "tunnel": True, "bridge": True},
}
KEEP = ["element", "id", "name", "amenity", "shop", "healthcare", "highway", "man_made", "railway", "substance", "location", "tunnel", "bridge", "geometry"]


def safe(code):
    return code.replace("/", "_")


def main():
    wards = gpd.read_file(EXP_WARDS)
    want = sys.argv[1:] or [w for w in wards["ward"] if w not in ORIGINAL]
    for code in want:
        row = wards[wards["ward"] == code]
        if row.empty:
            print(f"{code}: not in {EXP_WARDS.name}, skipped")
            continue
        out = OUT / safe(code)
        out.mkdir(parents=True, exist_ok=True)
        poly = gpd.GeoSeries(row.to_crs(METRIC_CRS).geometry.buffer(150), crs=METRIC_CRS).to_crs(4326).iloc[0]
        if not (out / "drive.graphml").exists():
            g = ox.graph_from_polygon(poly, network_type="drive", simplify=True, retain_all=False)
            ox.save_graphml(g, out / "drive.graphml")
            print(f"{code}: drive {len(g.nodes)} nodes / {len(g.edges)} edges")
            del g
        for name, tags in LAYERS.items():
            if (out / f"{name}.gpkg").exists():
                continue
            try:
                f = ox.features_from_polygon(poly, tags).reset_index()
            except Exception as e:  # osmnx raises when nothing matches
                print(f"{code}: {name} none ({str(e)[:60]})")
                continue
            f = f[[c for c in KEEP if c in f.columns]]
            f["geometry"] = f.geometry.apply(lambda geom: geom if geom.geom_type in ("Point", "LineString", "MultiLineString") else geom.centroid)
            f.to_file(out / f"{name}.gpkg", driver="GPKG")
            print(f"{code}: {name} {len(f)}")


if __name__ == "__main__":
    main()
