"""Export the transit network for the web map: rail and metro lines, stations, and bus segments.

Each station and bus segment carries departures per hour around 05:00, 11:00 and 00:30, taken from the same
merged timetable the travel-time model uses (build_network.py), so the map can show the network thinning out
at night.

Outputs
  data/out/transit_network.geojson   FeatureCollection, `kind` = rail | metro | station | bus
    rail / metro : LineString/MultiLineString from the feeds' shapes.txt (one per physical line; AC locals share
                   the ordinary line's track), with the feed's own `color`
    station      : rail or metro stop with dep_0500 / dep_1100 / dep_0030 (departures per hour, both directions)
    bus          : consecutive-stop segment (bus feed has no shapes, and stops are a few hundred metres apart, so
                   straight segments follow the streets closely), clipped to the study wards + ~2 km, with the
                   same three counts summed over both directions. Segments over 3 km (express hops) are dropped.

Run (after build_network.py): .venv/Scripts/python pipelines/transit/export_network_map.py
"""
import json

import geopandas as gpd
import numpy as np
import pandas as pd
from shapely.geometry import LineString, Point, mapping
from shapely.ops import linemerge, unary_union

import config as C

FEEDS = C.RAW / "feeds"
# Departure windows around each scenario time (minutes after midnight of the service day; 00:30 → 24:30).
WINDOWS = {"0500": (270, 330), "1100": (630, 690), "0030": (1440, 1500)}
# same track as another line: AC locals, and the Metro 7/9 through service
SKIP_ROUTES = {"WR_WESTERN_AC", "CR_CENTRAL_AC", "CR_HARBOUR_AC", "L7_9"}
MAX_BUS_SEGMENT_M = 3000
SIMPLIFY_DEG = 0.00015  # ~15 m


def round_geom(g, nd=5):
    return json.loads(json.dumps(mapping(g)), parse_float=lambda x: round(float(x), nd))


def line_features(feed: str, kind: str) -> list:
    routes = pd.read_csv(FEEDS / feed / "routes.txt", dtype=str)
    trips = pd.read_csv(FEEDS / feed / "trips.txt", dtype=str, usecols=["route_id", "shape_id"])
    shapes = pd.read_csv(FEEDS / feed / "shapes.txt", dtype={"shape_id": str})
    shapes = shapes.sort_values(["shape_id", "shape_pt_sequence"])
    geoms = {sid: LineString(g[["shape_pt_lon", "shape_pt_lat"]].to_numpy())
             for sid, g in shapes.groupby("shape_id") if len(g) > 1}
    s, w, n, e = C.REGION_BBOX
    region = gpd.GeoSeries.from_xy([w, e], [s, n]).total_bounds  # minx, miny, maxx, maxy
    from shapely.geometry import box
    clip = box(*region)
    out = []
    for _, r in routes.iterrows():
        if r.route_id in SKIP_ROUTES:
            continue
        sids = trips.loc[trips.route_id == r.route_id, "shape_id"].dropna().unique()
        parts = [geoms[x] for x in sids if x in geoms]
        if not parts:
            continue
        u = unary_union(parts)
        g = (linemerge(u) if u.geom_type == "MultiLineString" else u).intersection(clip).simplify(SIMPLIFY_DEG)
        if g.is_empty:
            continue
        name = r.get("route_long_name") or r.get("route_short_name") or r.route_id
        short = r.get("route_short_name") if isinstance(r.get("route_short_name"), str) else ""
        out.append({"type": "Feature",
                    "properties": {"kind": kind, "id": r.route_id, "name": name, "short": short,
                                   "color": "#" + str(r.get("route_color") or "9AA5B4").lstrip("#")},
                    "geometry": round_geom(g)})
    return out


def main():
    stops = pd.read_csv(C.INTERIM / "stops.csv")
    net = np.load(C.INTERIM / "connections.npz")
    dep, frm, to = net["dep"], net["frm"], net["to"]

    # departures per stop and per (stop -> next stop) segment in each window
    stop_counts = {}
    seg_counts = {}
    for key, (lo, hi) in WINDOWS.items():
        m = (dep >= lo) & (dep < hi)
        per_hour = 60.0 / (hi - lo)
        stop_counts[key] = pd.Series(frm[m]).value_counts() * per_hour
        a, b = np.minimum(frm[m], to[m]), np.maximum(frm[m], to[m])  # both directions together
        seg_counts[key] = pd.Series(1, index=pd.MultiIndex.from_arrays([a, b])).groupby(level=[0, 1]).sum() * per_hour

    features = line_features("rail", "rail") + line_features("metro", "metro")

    # stations (rail + metro) inside the region
    s, w, n, e = C.REGION_BBOX
    st = stops[stops.feed.isin(["rail", "metro"]) & stops.lat.between(s, n) & stops.lon.between(w, e)]
    for _, r in st.iterrows():
        props = {"kind": "station", "mode": r.feed, "name": r["name"]}
        for key in WINDOWS:
            props[f"dep_{key}"] = round(float(stop_counts[key].get(r.stop_idx, 0.0)), 1)
        features.append({"type": "Feature", "properties": props,
                         "geometry": {"type": "Point", "coordinates": [round(r.lon, 5), round(r.lat, 5)]}})

    # bus segments near the study wards
    wards = gpd.read_file(C.WARDS_FILE).to_crs(4326)
    area = wards.union_all().buffer(0.02)
    bus = stops[stops.feed == "bus"].set_index("stop_idx")
    inside = {i for i, r in bus.iterrows() if area.contains(Point(r.lon, r.lat))}
    pairs = set()
    for key in WINDOWS:
        pairs |= set(seg_counts[key].index)
    n_bus = 0
    for a, b in pairs:
        if a not in inside or b not in inside:
            continue
        pa, pb = bus.loc[a], bus.loc[b]
        dx = (pb.lon - pa.lon) * 111320 * np.cos(np.radians(19.07))
        dy = (pb.lat - pa.lat) * 110540
        if np.hypot(dx, dy) > MAX_BUS_SEGMENT_M:
            continue
        props = {"kind": "bus"}
        for key in WINDOWS:
            props[f"dep_{key}"] = round(float(seg_counts[key].get((a, b), 0.0)), 1)
        features.append({"type": "Feature", "properties": props,
                         "geometry": {"type": "LineString",
                                      "coordinates": [[round(pa.lon, 5), round(pa.lat, 5)],
                                                      [round(pb.lon, 5), round(pb.lat, 5)]]}})
        n_bus += 1

    out = {"type": "FeatureCollection",
           "name": "transit_network",
           "metadata": {"windows": {k: f"{v[0] // 60 % 24:02d}:{v[0] % 60:02d}-{v[1] // 60 % 24:02d}:{v[1] % 60:02d}"
                                    for k, v in WINDOWS.items()},
                        "counts": "departures per hour in the window, both directions",
                        "source": "community GTFS (rail, metro, BEST/NMMT/TMT/KDMT bus) via build_network.py"},
           "features": features}
    path = C.OUT / "transit_network.geojson"
    path.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    kinds = pd.Series([f["properties"]["kind"] for f in features]).value_counts().to_dict()
    print(f"wrote {path} ({path.stat().st_size / 1e6:.1f} MB): {kinds}; bus segments kept: {n_bus}")


if __name__ == "__main__":
    main()
