"""Slum-cluster polygons for Mumbai (digitised by the Datameet community in 2017 from the SRA's slum-cluster
PDF map; licence not stated, so credit "SRA / Datameet community" and don't redistribute).

Source: https://github.com/nishadhka/Municipal_Spatial_Data/blob/master/Mumbai/slumClusters.geojson
Output: data/raw/fiscal/slum_clusters.gpkg (clipped to the demo wards + 300 m)
Run:    .venv/Scripts/python pipelines/fiscal/fetch_slums.py
"""
import json
import urllib.request

import geopandas as gpd

import config as C

URL = "https://raw.githubusercontent.com/nishadhka/Municipal_Spatial_Data/master/Mumbai/slumClusters.geojson"


def main():
    req = urllib.request.Request(URL, headers={"User-Agent": C.USER_AGENT})
    with urllib.request.urlopen(req, timeout=300) as r:
        g = gpd.GeoDataFrame.from_features(json.load(r)["features"], crs=4326)
    g["geometry"] = g.geometry.buffer(0)  # repair self-intersections from digitising
    area = gpd.read_file(C.WARDS_FILE).to_crs(4326).union_all().buffer(0.003)
    g = g[g.intersects(area)]
    C.RAW.mkdir(parents=True, exist_ok=True)
    g[["geometry"]].to_file(C.RAW / "slum_clusters.gpkg", driver="GPKG")
    print(f"slum clusters near demo wards: {len(g):,}")


if __name__ == "__main__":
    main()
