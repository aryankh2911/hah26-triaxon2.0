"""Download roads, buildings and informal-settlement polygons for the demo wards (OSM via osmnx).

Outputs (data/raw/fiscal/, git-ignored): roads.gpkg, buildings.gpkg, informal.gpkg
Run: .venv/Scripts/python pipelines/fiscal/fetch_osm.py [--refresh] [--overpass <api url>]
"""
import sys

import geopandas as gpd
import osmnx as ox

import config as C


def main():
    refresh = "--refresh" in sys.argv
    C.RAW.mkdir(parents=True, exist_ok=True)
    ox.settings.useragent = C.USER_AGENT
    ox.settings.cache_folder = str(C.RAW / "osmnx_cache")
    ox.settings.requests_timeout = 300
    if "--overpass" in sys.argv:  # e.g. --overpass https://maps.mail.ru/osm/tools/overpass/api when the main server is overloaded
        ox.settings.overpass_url = sys.argv[sys.argv.index("--overpass") + 1]
    area = gpd.read_file(C.WARDS_FILE).to_crs(4326).union_all().buffer(0.003)  # ~300 m buffer

    roads_f = C.RAW / "roads.gpkg"
    if refresh or not roads_f.exists():
        G = ox.graph_from_polygon(area, network_type="drive", simplify=True, retain_all=True)
        edges = ox.graph_to_gdfs(ox.convert.to_undirected(G), nodes=False)
        keep = [c for c in ("highway", "lanes", "name", "length", "oneway", "geometry") if c in edges]
        edges = edges[keep].reset_index(drop=True)
        for c in ("highway", "lanes", "name"):  # osmnx can give lists after simplification
            if c in edges:
                edges[c] = edges[c].apply(lambda v: v[0] if isinstance(v, list) else v)
        edges.to_file(roads_f, driver="GPKG")
        print(f"roads: {len(edges):,} segments, {edges['length'].sum() / 1000:,.0f} km")

    bld_f = C.RAW / "buildings.gpkg"
    if refresh or not bld_f.exists():
        b = ox.features_from_polygon(area, tags={"building": True})
        b = b[b.geom_type.isin(["Polygon", "MultiPolygon"])].reset_index()
        keep = [c for c in ("building", "building:levels", "name", "geometry") if c in b]
        b[keep].to_file(bld_f, driver="GPKG")
        print(f"buildings: {len(b):,}")

    inf_f = C.RAW / "informal.gpkg"
    if refresh or not inf_f.exists():
        try:
            f = ox.features_from_polygon(area, tags={"residential": ["slum", "informal"], "place": ["slum"]})
            f = f[f.geom_type.isin(["Polygon", "MultiPolygon"])].reset_index()
        except ox._errors.InsufficientResponseError:
            f = gpd.GeoDataFrame(geometry=[], crs=4326)
        f[["geometry"]].to_file(inf_f, driver="GPKG")
        print(f"informal-settlement polygons: {len(f):,}")


if __name__ == "__main__":
    main()
