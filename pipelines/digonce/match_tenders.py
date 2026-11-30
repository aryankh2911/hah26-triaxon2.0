"""Place the roads named in BMC tenders (ref/bmc_tender_roads.csv) on OpenStreetMap streets.

Tender names are free text ("Swadeshi Mill road from Police station to Pumping station"), so each one is
reduced to its core name and compared with the names of OSM drive-network streets inside the same ward
(+300 m). Only confident matches are kept: an exact core-name match, or a close one (difflib ratio >= 0.9 on
cores of at least 8 letters). Anything else stays "named in the tender, not located" and is never guessed.

Output: data/out/digonce/tender_roads.geojson (matched street segments, one feature per OSM edge) and
ref/bmc_tender_roads_matched.csv (every tender road with its match status).
Usage: python match_tenders.py
"""
import csv
import difflib
import json
import re

import geopandas as gpd
import osmnx as ox
from shapely.geometry import mapping

import config as C

WARDS = C.ROOT / "data" / "ref" / "demo_wards.geojson"
IN = C.HERE / "ref" / "bmc_tender_roads.csv"
OUT_CSV = C.HERE / "ref" / "bmc_tender_roads_matched.csv"
OUT_GEO = C.OUT / "digonce" / "tender_roads.geojson"
ORIGINAL = {"K/E", "H/E", "L"}
SIDE = re.compile(r"side ?strip|\(ss\)", re.I)   # works on the road's edges only, not a full rebuild

STOP = {"road", "rd", "marg", "lane", "ln", "gully", "galli", "gulli", "path", "side", "strip", "strips",
        "sidestrip", "sidestrips", "off", "internal", "of", "the", "main", "street", "st", "mtr", "mtrs", "m", "and",
        "w", "e", "west", "east", "malad", "andheri", "kurla", "bandra", "santacruz", "bhandup", "mulund", "govandi",
        "mankhurd", "carriageway", "with", "part", "portion", "existing", "dp", "near", "nr", "opp", "behind", "village"}
ALIAS = {"x": "cross", "number": "no", "no.": "no", "rd.": "rd", "nagr": "nagar", "pumping": "pumping", "lbs": "lbs", "l.b.s": "lbs",
         "m.g": "mg", "s.v": "sv", "j.p": "jp", "v.n": "vn", "jvlr": "jvlr"}


def core(name):
    s = name.lower()
    s = re.sub(r"\(.*?\)|\(.*$", " ", s)                     # bracketed from/to notes
    s = re.split(r"\b(?:from|between|bet'n|upto|up to)\b", s)[0]
    s = re.sub(r"\bno\.?\s*(\d+)", r"no \1", s)
    s = re.sub(r"(\b[a-z])\.\s*(?=[a-z]\b)", r"\1", s)       # initials: "s. v." -> "sv"
    toks = [ALIAS.get(t, t) for t in re.findall(r"[a-z0-9']+", s)]
    toks = [t.strip("'") for t in toks if t.strip("'") and t.strip("'") not in STOP]
    return " ".join(toks)


def ward_graph(code):
    if code in ORIGINAL:
        return C.RAW / "drive.graphml"
    return C.RAW / "expansion" / code.replace("/", "_") / "drive.graphml"


def main():
    wards = gpd.read_file(WARDS).set_index("ward")
    tenders = list(csv.DictReader(IN.open(encoding="utf-8")))
    feats, rows, cache = [], [], {}
    for code in wards.index:
        todo = [t for t in tenders if t["ward"] == code]
        if not todo:
            continue
        path = ward_graph(code)
        if not path.exists():
            for t in todo:
                rows.append({**t, "status": "street network not fetched yet", "osm_name": "", "length_m": ""})
            print(f"{code}: {len(todo)} tender roads, no street network yet")
            continue
        if path not in cache:
            g = ox.load_graphml(path)
            cache.clear()
            cache[path] = ox.graph_to_gdfs(g, nodes=False)[["name", "length", "geometry"]].reset_index()
            del g
        edges = cache[path]
        area = gpd.GeoSeries([wards.loc[code].geometry], crs=4326).to_crs(C.METRIC_CRS).buffer(300).to_crs(4326).iloc[0]
        e = edges[edges.intersects(area)].copy().set_crs(4326, allow_override=True)
        e["name"] = e["name"].apply(lambda n: n[0] if isinstance(n, list) else n)
        e = e[e["name"].notna()]
        e["core"] = e["name"].map(core)
        names = {c: grp for c, grp in e.groupby("core") if c}
        found = 0
        for t in todo:
            c = core(t["road"])
            hit, how = None, ""
            if len(c) >= 4 and c in names:
                hit, how = c, "exact"
            elif len(c.replace(" ", "")) >= 8:
                best = difflib.get_close_matches(c, list(names), n=1, cutoff=0.9)
                if best:
                    hit, how = best[0], "close"
            if hit is not None and re.findall(r"\d+", c) != re.findall(r"\d+", hit):
                hit = None                                   # "Road no. 1" must not land on "Road no. 2"
            if hit is not None:
                blobs = names[hit].to_crs(C.METRIC_CRS).buffer(40).union_all()
                if getattr(blobs, "geoms", None) is not None and len(blobs.geoms) > 1:
                    rows.append({**t, "status": "ambiguous (several streets share this name)", "osm_name": names[hit]["name"].iloc[0], "length_m": ""})
                    continue
            if hit is None:
                rows.append({**t, "status": "not located", "osm_name": "", "length_m": ""})
                continue
            seg = names[hit]
            found += 1
            rows.append({**t, "status": f"located ({how})", "osm_name": seg["name"].iloc[0], "length_m": round(float(seg["length"].sum()))})
            for _, r in seg.iterrows():
                feats.append({"type": "Feature", "geometry": mapping(r.geometry),
                              "properties": {"tender": t["tender"], "tender_date": t["tender_date"], "ward": code,
                                             "road": t["road"], "osm_name": r["name"], "match": how,
                                             "side_strips": bool(SIDE.search(t["road"]))}})
        print(f"{code}: {found} of {len(todo)} tender roads located")
    fields = ["tender", "tender_date", "ward", "sr", "road", "status", "osm_name", "length_m", "source_url"]
    with OUT_CSV.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=fields)
        w.writeheader()
        for r in rows:
            w.writerow({k: r.get(k, "") for k in fields})
    OUT_GEO.parent.mkdir(parents=True, exist_ok=True)
    OUT_GEO.write_text(json.dumps({"type": "FeatureCollection", "features": feats}), encoding="utf-8")
    print(f"-> {OUT_GEO.relative_to(C.ROOT)} ({len(feats)} segments), {OUT_CSV.relative_to(C.HERE)}")


if __name__ == "__main__":
    main()
