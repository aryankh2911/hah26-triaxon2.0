"""Shared loaders and geometry helpers for the dig-once pipeline."""
import difflib
import re
from functools import lru_cache

import geopandas as gpd
import numpy as np
import osmnx as ox
import pandas as pd

from config import AREAS_FILE, METRIC_CRS, RAW, WARDS_FILE

# Road classes where utilities actually dig (flyovers, highways' main carriageway, links excluded).
DIG_CLASSES = {"primary", "secondary", "tertiary", "residential", "living_street", "unclassified"}
NARROW_CLASSES = {"residential", "living_street", "unclassified"}


def first(v):
    return v[0] if isinstance(v, list) else v


@lru_cache(maxsize=1)
def wards():
    return gpd.read_file(WARDS_FILE).to_crs(METRIC_CRS)


@lru_cache(maxsize=1)
def segments():
    """Undirected, de-duplicated drive edges where digging happens, in metric CRS."""
    g = ox.load_graphml(RAW / "drive.graphml")
    e = ox.graph_to_gdfs(g, nodes=False).reset_index()
    e["hw"] = e["highway"].apply(first)
    e["name"] = e["name"].apply(first) if "name" in e else None
    e["surface"] = e["surface"].apply(first) if "surface" in e else None
    bridge = e["bridge"].apply(first) if "bridge" in e else pd.Series(None, index=e.index)
    e["pair"] = [tuple(sorted((u, v))) for u, v in zip(e["u"], e["v"])]
    e = e.drop_duplicates("pair")
    flyover = e["name"].fillna("").str.contains("Flyover|Elevated|Bridge|Skywalk", case=False)
    e = e[e["hw"].isin(DIG_CLASSES) & bridge.reindex(e.index).isna() & ~flyover]
    e = e.to_crs(METRIC_CRS)
    e["len_m"] = e.length.round(1)
    w = wards()[["ward", "geometry"]]
    cent = e.copy()
    cent["geometry"] = e.geometry.interpolate(0.5, normalized=True)
    j = gpd.sjoin(cent[["geometry"]], w, how="left", predicate="within")
    e["ward"] = j["ward"].groupby(level=0).first().reindex(e.index)
    e = e[e["ward"].notna()].reset_index(drop=True)
    e["sid"] = [f"s{i:05d}" for i in range(len(e))]
    return e[["sid", "u", "v", "name", "hw", "surface", "ward", "len_m", "geometry"]]


@lru_cache(maxsize=1)
def node_index():
    """node -> list of segment row positions."""
    s = segments()
    idx = {}
    for pos, (u, v) in enumerate(zip(s["u"], s["v"])):
        idx.setdefault(u, []).append(pos)
        idx.setdefault(v, []).append(pos)
    return idx


def chain(start_pos, target_m, rng, same_name=True):
    """Grow a contiguous stretch from one segment along the same road until ~target_m."""
    s = segments()
    idx = node_index()
    name = s.at[start_pos, "name"]
    hw = s.at[start_pos, "hw"]
    picked = [start_pos]
    total = s.at[start_pos, "len_m"]
    ends = [s.at[start_pos, "u"], s.at[start_pos, "v"]]
    used = {start_pos}
    while total < target_m:
        grown = False
        for k in rng.permutation(2):
            node = ends[k]
            for pos in idx.get(node, []):
                if pos in used:
                    continue
                same = (s.at[pos, "name"] == name) if (same_name and isinstance(name, str)) else (s.at[pos, "hw"] == hw)
                if not same:
                    continue
                used.add(pos)
                picked.append(pos)
                total += s.at[pos, "len_m"]
                ends[k] = s.at[pos, "v"] if s.at[pos, "u"] == node else s.at[pos, "u"]
                grown = True
                break
            if total >= target_m:
                break
        if not grown:
            break
    return picked, total


def norm(name):
    n = str(name).lower()
    n = re.sub(r"\b(rd|road|marg|lane|ln|galli|street|st)\b\.?", " ", n)
    n = n.replace("ft", "feet")
    return re.sub(r"[^a-z0-9 ]+", " ", n).split()


def match_road(name, candidates):
    """Best OSM name match for a BMC road name (difflib on normalised tokens)."""
    target = " ".join(norm(name))
    best, score = None, 0.0
    for c in candidates:
        r = difflib.SequenceMatcher(None, target, " ".join(norm(c))).ratio()
        if r > score:
            best, score = c, r
    return (best, score) if score >= 0.84 else (None, score)


@lru_cache(maxsize=1)
def hexes():
    a = gpd.read_file(AREAS_FILE).to_crs(METRIC_CRS)
    a["hex_area"] = a.area
    return a


def layer(name):
    f = RAW / f"{name}.gpkg"
    if not f.exists():
        return gpd.GeoDataFrame(geometry=[], crs=4326).to_crs(METRIC_CRS)
    return gpd.read_file(f).to_crs(METRIC_CRS)


def lognorm_sf(x, median, sigma):
    """P(X > x) for lognormal X."""
    from math import erf, log, sqrt
    if x <= 0:
        return 1.0
    z = (log(x) - log(median)) / sigma
    return 0.5 * (1 - erf(z / sqrt(2)))


def to_wgs(gdf):
    out = gdf.to_crs(4326)
    out["geometry"] = out.geometry.set_precision(1e-5)
    return out


def rng_for(seed):
    return np.random.default_rng(seed)
