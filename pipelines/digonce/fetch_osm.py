"""Download OSM roads, POIs and mapped pipelines for the three demo wards (cached in data/raw/digonce)."""
import geopandas as gpd
import osmnx as ox

from config import RAW, WARDS_FILE, METRIC_CRS

ox.settings.use_cache = True
ox.settings.cache_folder = str(RAW / "osmnx_cache")
ox.settings.log_console = False
ox.settings.requests_timeout = 180


def area_polygon(buffer_m=150):
    wards = gpd.read_file(WARDS_FILE)
    return wards.to_crs(METRIC_CRS).union_all().buffer(buffer_m), wards


def main():
    RAW.mkdir(parents=True, exist_ok=True)
    poly_m, _ = area_polygon()
    poly = gpd.GeoSeries([poly_m], crs=METRIC_CRS).to_crs(4326).iloc[0]

    for net in ("drive", "walk"):
        path = RAW / f"{net}.graphml"
        if path.exists():
            continue
        print(net, "network ...")
        g = ox.graph_from_polygon(poly, network_type=net, simplify=True, retain_all=False)
        ox.save_graphml(g, path)
        print("  nodes", len(g.nodes), "edges", len(g.edges))
        del g

    layers = {
        "schools": {"amenity": ["school", "college", "kindergarten"]},
        "health": {"amenity": ["hospital", "clinic", "doctors"], "healthcare": ["hospital", "clinic"]},
        "shops": {"shop": True, "amenity": ["marketplace", "restaurant", "cafe", "fast_food", "pharmacy", "bank"]},
        "bus_stops": {"highway": "bus_stop"},
        "fire_police": {"amenity": ["fire_station", "police"]},
        "pipelines": {"man_made": "pipeline"},
        "rail": {"railway": ["subway", "light_rail", "rail", "construction", "monorail"]},
    }
    for name, tags in layers.items():
        if (RAW / f"{name}.gpkg").exists():
            continue
        print(name, "...")
        try:
            f = ox.features_from_polygon(poly, tags)
        except Exception as e:  # osmnx raises when nothing matches
            print("  none:", e)
            continue
        f = f.reset_index()[[c for c in ["element", "id", "name", "amenity", "shop", "healthcare", "highway",
                                          "man_made", "railway", "substance", "location", "geometry"] if c in f.reset_index().columns]]
        f["geometry"] = f.geometry.apply(lambda geom: geom if geom.geom_type in ("Point", "LineString", "MultiLineString") else geom.centroid)
        f.to_file(RAW / f"{name}.gpkg", driver="GPKG")
        print("  ", len(f))


if __name__ == "__main__":
    main()
