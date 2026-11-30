"""Real, per-hexagon road-works signals for all nine wards -> data/out/digonce/signals.json,
and adds them to layer_digonce.json (metrics.real + reasons) without touching any score.

Every signal here comes from a public source; nothing is simulated:
  tender_road_m          street length named in a BMC road-works tender for concrete rebuilding, placed on OSM
                         (match_tenders.py); side-strip-only works are listed in tender_roads but not counted
  trunk_pipeline_m       mapped pipelines (OSM man_made=pipeline): water mains a careless trench can strike
  metro_works_m          rail/metro under construction (OSM railway=construction)
  schools_on_main_roads  schools within 60 m of a primary/secondary/tertiary/trunk road: closures hit them first
  flood_spot             a news-reported waterlogging spot within 300 m (ref/flood_spots.json)
Wards whose OSM extract hasn't been fetched yet get null for the OSM-based signals (never 0).
Usage: python real_signals.py   (after analyze.py, tenders.py and match_tenders.py)
"""
import csv
import json

import geopandas as gpd
import h3
import osmnx as ox
import pandas as pd
from shapely.geometry import Point, Polygon

import config as C

WARDS = C.ROOT / "data" / "ref" / "demo_wards.geojson"
ORIGINAL = {"K/E", "H/E", "L"}
MAIN = {"primary", "primary_link", "secondary", "secondary_link", "tertiary", "trunk", "trunk_link"}
TENDERS = C.HERE / "ref" / "bmc_tender_roads.csv"
TENDER_GEO = C.DETAIL / "tender_roads.geojson"


def raw_dir(ward):
    return C.RAW if ward in ORIGINAL else C.RAW / "expansion" / ward.replace("/", "_")


def grid():
    w = json.loads(WARDS.read_text(encoding="utf-8"))
    rows = []
    for f in w["features"]:
        for c in h3.h3shape_to_cells(h3.geo_to_h3shape(f["geometry"]), 8):
            ring = [(lng, lat) for lat, lng in h3.cell_to_boundary(c)]
            rows.append({"h3_id": c, "ward": f["properties"]["ward"], "geometry": Polygon(ring)})
    return gpd.GeoDataFrame(rows, crs=4326).to_crs(C.METRIC_CRS)


def read(ward, name):
    p = raw_dir(ward) / f"{name}.gpkg"
    return gpd.read_file(p).to_crs(C.METRIC_CRS) if p.exists() else None


def length_in(hexes, lines):
    if lines is None or lines.empty:
        return pd.Series(0.0, index=hexes.index)
    lines = lines[lines.geom_type.isin(["LineString", "MultiLineString"])]
    sj = gpd.sjoin(lines[["geometry"]], hexes[["h3_id", "geometry"]], predicate="intersects")
    cell = hexes.set_index("h3_id").geometry
    sj["m"] = [g.intersection(cell[h]).length for g, h in zip(sj.geometry, sj["h3_id"])]
    by = sj.groupby("h3_id")["m"].sum()
    return hexes["h3_id"].map(by).fillna(0.0)


def flood_spots():
    spots = json.loads(C.FLOOD_SPOTS_FILE.read_text(encoding="utf-8"))["spots"]
    return gpd.GeoDataFrame(spots, geometry=[Point(s["lnglat"]) for s in spots], crs=4326).to_crs(C.METRIC_CRS)


def main():
    hx = grid()
    out = {}
    tg = gpd.read_file(TENDER_GEO).to_crs(C.METRIC_CRS) if TENDER_GEO.exists() else None
    tenders = list(csv.DictReader(TENDERS.open(encoding="utf-8")))
    spots = flood_spots()
    for ward, part in hx.groupby("ward"):
        part = part.copy()
        named = [t for t in tenders if t["ward"] == ward]
        have_osm = (raw_dir(ward) / "drive.graphml").exists()
        t_all = tg[tg["ward"] == ward] if tg is not None else None
        # side-strip works touch only the road's edges: listed as tender roads, not counted as rebuilt length
        t_lines = t_all[~t_all["side_strips"].astype(bool)] if t_all is not None and "side_strips" in t_all else t_all
        part["tender_road_m"] = length_in(part, t_lines)
        hit = gpd.sjoin(part[["h3_id", "geometry"]], t_all[["road", "tender", "geometry"]], predicate="intersects") if t_all is not None and not t_all.empty else None
        if have_osm:
            part["trunk_pipeline_m"] = length_in(part, read(ward, "pipelines"))
            rail = read(ward, "rail")
            part["metro_works_m"] = length_in(part, rail[rail.get("railway") == "construction"] if rail is not None and "railway" in rail else None)
            g = ox.load_graphml(raw_dir(ward) / "drive.graphml")
            e = ox.graph_to_gdfs(g, nodes=False)[["highway", "geometry"]].to_crs(C.METRIC_CRS)
            del g
            e = e[e["highway"].apply(lambda v: bool(set(v if isinstance(v, list) else [v]) & MAIN))]
            sch = read(ward, "schools")
            if sch is not None and not sch.empty and not e.empty:
                sch = sch[sch.geometry.distance(e.union_all()) <= 60] if len(e) else sch.iloc[0:0]
                cnt = gpd.sjoin(sch[["geometry"]], part[["h3_id", "geometry"]], predicate="within").groupby("h3_id").size()
                part["schools_on_main_roads"] = part["h3_id"].map(cnt).fillna(0)
            else:
                part["schools_on_main_roads"] = 0
        else:
            for k in ("trunk_pipeline_m", "metro_works_m", "schools_on_main_roads"):
                part[k] = None
        near = gpd.sjoin(part[["h3_id", "geometry"]], spots.set_geometry(spots.buffer(300))[["name", "geometry"]], predicate="intersects")
        spot_of = near.groupby("h3_id")["name"].first()
        for _, r in part.iterrows():
            h = r["h3_id"]
            roads = sorted(set(hit.loc[hit["h3_id"] == h, "road"])) if hit is not None else []
            out[h] = {
                "ward": ward,
                "tender_road_m": int(r["tender_road_m"]),
                "tender_roads": roads[:6],
                "tender_roads_named_in_ward": len(named),
                "tenders": sorted({t["tender"] for t in named}),
                "trunk_pipeline_m": None if r["trunk_pipeline_m"] is None else int(r["trunk_pipeline_m"]),
                "metro_works_m": None if r["metro_works_m"] is None else int(r["metro_works_m"]),
                "schools_on_main_roads": None if r["schools_on_main_roads"] is None else int(r["schools_on_main_roads"]),
                "flood_spot": spot_of.get(h),
                "osm_fetched": have_osm,
            }
        print(f"{ward}: {len(part)} hexes, {int(part['tender_road_m'].sum() / 1000)} km tendered roads placed, OSM {'yes' if have_osm else 'not yet'}")
    (C.DETAIL / "signals.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    write_records(spots)

    layer_path = C.OUT / "layer_digonce.json"
    layer = json.loads(layer_path.read_text(encoding="utf-8"))
    for h, v in layer.items():
        s = out.get(h)
        if not s:
            continue
        v["metrics"]["real"] = s
        real = reasons(s)
        base = [r for r in v["reasons"] if not r.startswith(("Named in BMC tender", "No roadwork data", "Roadwork permits aren't public", "Near a reported waterlogging", "m of mapped trunk"))]
        if v["score"] is None:
            v["reasons"] = ["Roadwork permits aren't public for this ward, so there's no score yet"] + real
        else:
            v["reasons"] = base + real[:1]
    layer_path.write_text(json.dumps(layer, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"-> {(C.DETAIL / 'signals.json').relative_to(C.ROOT)}; layer_digonce.json metrics.real added to {len(out)} hexes")


def write_records(spots):
    """Ward-by-ward list of the public records behind the signals, for the web's "On record" panel."""
    matched = C.HERE / "ref" / "bmc_tender_roads_matched.csv"
    rows = list(csv.DictReader(matched.open(encoding="utf-8"))) if matched.exists() else []
    wards = {}
    for r in rows:
        w = wards.setdefault(r["ward"], {"tenders": {}, "roads": [], "flood_spots": []})
        w["tenders"][r["tender"]] = {"date": r["tender_date"], "url": r["source_url"]}
        w["roads"].append({"tender": r["tender"], "road": r["road"], "status": r["status"],
                           "osm_name": r["osm_name"] or None, "length_m": int(r["length_m"]) if r["length_m"] else None})
    raw = json.loads(C.FLOOD_SPOTS_FILE.read_text(encoding="utf-8"))["spots"]
    for sp in raw:
        wards.setdefault(sp["ward"], {"tenders": {}, "roads": [], "flood_spots": []})["flood_spots"].append(
            {k: sp.get(k) for k in ("name", "lnglat", "precision", "note", "source")})
    (C.DETAIL / "records.json").write_text(json.dumps(wards, ensure_ascii=False, indent=1), encoding="utf-8")


def reasons(s):
    r = []
    if s["tender_road_m"]:
        names = ", ".join(s["tender_roads"][:2])
        r.append(f"Named in BMC tender {'/'.join(s['tenders'])} for concrete rebuilding: {names} ({s['tender_road_m']} m here)")
    if s["flood_spot"]:
        r.append(f"Near a reported waterlogging spot: {s['flood_spot']}")
    if s["trunk_pipeline_m"]:
        r.append(f"{s['trunk_pipeline_m']} m of mapped trunk pipeline under or beside these roads")
    if s["metro_works_m"]:
        r.append(f"{s['metro_works_m']} m of Metro line under construction")
    if s["schools_on_main_roads"]:
        r.append(f"{s['schools_on_main_roads']} school{'s' if s['schools_on_main_roads'] > 1 else ''} on a main road")
    return r


if __name__ == "__main__":
    main()
