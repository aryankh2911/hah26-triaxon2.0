"""Turn simulated permits into the dig-once layer, cluster plans and the studio's detail files.

Writes:
  data/out/layer_digonce.json          contract file (score, metrics, reasons, clusters per hex)
  data/out/digonce/permits.geojson     every permit + its per-dig metrics
  data/out/digonce/clusters.json       clash clusters, merged plans, clash pairs (for slider re-clustering)
  data/out/digonce/roads.geojson       road segments for the "Before you sign" permit check
  data/out/digonce/context.geojson     metro lines, mapped pipelines, schools, hospitals, bus stops
  data/out/digonce/summary.json        KPIs, AQI, stories, case cards, assumptions, sources
"""
import json
import math
from datetime import timedelta

import geopandas as gpd
import networkx as nx
import numpy as np
import osmnx as ox
import pandas as pd
import requests
from shapely import STRtree
from shapely.geometry import Point
from shapely.ops import unary_union

import config as C
from model import NARROW_CLASSES, hexes, layer, lognorm_sf, segments, to_wgs, wards

INTERIM = C.ROOT / "data" / "interim" / "digonce"
DEPTH_ORDER = ["mmrda", "bmc_swd", "bmc_hyd", "aeml", "mgl", "telecom", "bmc_rd"]  # deepest first, road last
MAJOR = {"primary", "secondary", "tertiary"}


# ------------------------------------------------------------------------------------------ AQI
def aqi_by_ward():
    cache = C.RAW / "aqi.json"
    if cache.exists():
        return json.loads(cache.read_text())
    out = {}
    for _, w in wards().to_crs(4326).iterrows():
        c = w.geometry.centroid
        url = ("https://air-quality-api.open-meteo.com/v1/air-quality"
               f"?latitude={c.y:.4f}&longitude={c.x:.4f}&hourly=pm10&past_days=30&forecast_days=0&timezone=Asia%2FKolkata")
        try:
            h = requests.get(url, timeout=30).json()["hourly"]
            s = pd.Series(h["pm10"], index=pd.to_datetime(h["time"])).dropna()
            daily = s.resample("D").mean()
            out[w["ward"]] = {"pm10_mean": round(float(s.mean()), 1), "pm10_max_day": round(float(daily.max()), 1),
                              "days_over_limit": int((daily > C.POOR_AQI_PM10).sum()), "days": int(len(daily)),
                              "source": "Open-Meteo Air Quality (CAMS model), last 30 days", "live": True}
        except Exception as e:  # offline: neutral placeholder, clearly marked
            out[w["ward"]] = {"pm10_mean": None, "days_over_limit": 0, "days": 0, "live": False, "error": str(e)[:80]}
    cache.write_text(json.dumps(out, indent=1))
    return out


# ------------------------------------------------------------------------------------- detours
class Walk:
    def __init__(self):
        g = ox.load_graphml(C.RAW / "walk.graphml")
        g = ox.project_graph(g, to_crs=C.METRIC_CRS)
        self.G = ox.convert.to_undirected(g)
        nodes, edges = ox.graph_to_gdfs(self.G)
        self.node_ids = nodes.index.to_numpy()
        self.node_tree = STRtree(nodes.geometry.to_numpy())
        self.edge_keys = list(edges.index)
        self.edge_mid = edges.geometry.interpolate(0.5, normalized=True).to_numpy()
        self.edge_tree = STRtree(self.edge_mid)

    def nearest(self, pt):
        return self.node_ids[self.node_tree.nearest(pt)]

    def detour(self, geom):
        parts = list(getattr(geom, "geoms", [geom]))
        ends = [Point(p.coords[0]) for p in parts] + [Point(p.coords[-1]) for p in parts]
        a, b = max(((p, q) for p in ends for q in ends), key=lambda pq: pq[0].distance(pq[1]))
        na, nb = self.nearest(a), self.nearest(b)
        if na == nb:
            return 0
        closed = {self.edge_keys[i][:2] for i in self.edge_tree.query(geom, predicate="dwithin", distance=10)}
        closed |= {(v, u) for u, v in closed}
        try:
            base = nx.shortest_path_length(self.G, na, nb, weight="length")
            after = nx.shortest_path_length(self.G, na, nb,
                                            weight=lambda u, v, d: None if (u, v) in closed else min(x.get("length", 1) for x in d.values()))
            return int(round(min(after - base, 3000)))
        except nx.NetworkXNoPath:
            return 3000


# ---------------------------------------------------------------------- missed problems: helpers
SHORT = {"mgl": "MGL", "aeml": "Adani", "telecom": "Telecom", "bmc_hyd": "BMC", "bmc_swd": "BMC", "mmrda": "MMRDA", "bmc_rd": "BMC"}


def build_ledger(p):
    """As-built ledger: per segment, the lines known to be in the ground from completed digs."""
    led = {}
    done = p[(p["status"] == "completed") & (p["agency"] != "bmc_rd")]
    for r in done.itertuples():
        when = r.actual_end if r.actual_end is not None else r.planned_end
        for sid in r.segment_ids:
            led.setdefault(sid, []).append({"permit": r.id, "utility": C.AGENCIES[r.agency]["utility"], "agency": SHORT[r.agency],
                                           "depth_m": C.AGENCIES[r.agency]["depth_m"], "year": when.year, "laid": when})
    return led


def known_under(led, segment_ids, before=None, exclude=()):
    seen = {}
    for sid in segment_ids:
        for k in led.get(sid, []):
            if k["permit"] in exclude or (before is not None and k["laid"] > before):
                continue
            key = (k["utility"], k["agency"])
            if key not in seen or k["year"] > seen[key]["year"]:
                seen[key] = k
    return sorted(seen.values(), key=lambda k: k["depth_m"])


def flood_spots():
    if not C.FLOOD_SPOTS_FILE.exists():
        return gpd.GeoDataFrame(columns=["name", "geometry"], geometry=[], crs=C.METRIC_CRS)
    d = json.loads(C.FLOOD_SPOTS_FILE.read_text(encoding="utf-8"))["spots"]
    g = gpd.GeoDataFrame(d, geometry=[Point(*x["lnglat"]) for x in d], crs=4326).to_crs(C.METRIC_CRS)
    return g


def overlaps(a0, a1, b0, b1):
    return a0 <= b1 and b0 <= a1


def future_utility_digs(p, segment_ids, exclude):
    """Telecom/power digs on these segments over the last two seasons: the expected count for the next two."""
    seg = set(segment_ids)
    m = p[p["agency"].isin(["telecom", "aeml"]) & ~p["id"].isin(exclude)]
    hits = [r for r in m.itertuples() if seg.intersection(r.segment_ids)]
    return hits


# ------------------------------------------------------------------------------- per-permit metrics
def permit_metrics(p, aqi):
    shops, schools, health = layer("shops"), layer("schools"), layer("health")
    bus, pipes = layer("bus_stops"), layer("pipelines")
    shop_tree, school_tree, health_tree, bus_tree = (STRtree(g.geometry.to_numpy()) for g in (shops, schools, health, bus))
    pipe_union = pipes.union_all()
    hx = hexes()
    walk = Walk()
    led = build_ledger(p)
    spots = flood_spots()
    seg_len = segments().set_index("sid")["len_m"].to_dict()

    rows = []
    for r in p.itertuples():
        g = r.geometry
        cc = r.concreted_on is not None
        surface = "cc" if cc else "asphalt"
        start, end = r.start, r.planned_end
        current = r.season == "current"
        if current:
            to_cut = (C.MONSOON_CUTOFF - start).days
            p_open = 1.0 if to_cut <= 0 else lognorm_sf(to_cut / max(r.duration_d, 1), C.OVERRUN_MEDIAN, C.OVERRUN_SIGMA)
            if r.status == "completed":
                p_open = 0.0
        else:
            p_open = 0.0
        months_since_cc = None
        if cc and r.concreted_on <= start:
            months_since_cc = round((start - r.concreted_on).days / 30.4, 1)
        n_shops = len(shop_tree.query(g, predicate="dwithin", distance=C.SHOP_BUFFER_M))
        n_school = len(school_tree.query(g, predicate="dwithin", distance=C.POI_BUFFER_M))
        n_health = len(health_tree.query(g, predicate="dwithin", distance=C.POI_BUFFER_M))
        n_bus = len(bus_tree.query(g, predicate="dwithin", distance=C.SHOP_BUFFER_M))
        buf = g.buffer(C.PEOPLE_BUFFER_M)
        inter = hx.geometry.intersection(buf).area
        residents = int((hx["population"] * inter / hx["hex_area"]).sum())
        pipe_d = float(g.distance(pipe_union))
        strike = []
        if pipe_d <= C.STRIKE_BUFFER_M:
            strike.append(f"{int(pipe_d)} m from a mapped trunk water pipeline")
        known = known_under(led, r.segment_ids, before=start, exclude={r.id})
        in_way = [k for k in known if k["utility"] != C.AGENCIES[r.agency]["utility"] and k["depth_m"] <= C.AGENCIES[r.agency]["depth_m"] + 0.3]
        if in_way and r.agency != "bmc_rd":
            strike.append(f"{len(in_way)} known line{'s' if len(in_way) > 1 else ''} in the way: " +
                          ", ".join(f"{k['agency']} {k['utility']} {k['depth_m']} m ({k['year']})" for k in in_way))
        open_end = C.AS_OF if r.status == "overdue" and end < C.AS_OF else end
        drain = None
        if current and len(spots) and overlaps(start, max(open_end, end), *C.DRAIN_WATCH):
            dd = spots.geometry.distance(g)
            if dd.min() <= C.DRAIN_BUFFER_M:
                drain = spots.iloc[int(dd.values.argmin())]["name"]
        exam = bool(current and n_school and overlaps(start, end, *C.EXAM_WINDOW))
        fut = future_utility_digs(p, r.segment_ids, exclude={r.id}) if current else []
        fut_m = sum(sum(seg_len.get(sid, 0) for sid in set(f.segment_ids) & set(r.segment_ids)) for f in fut)
        duct_cost = C.SPARE_DUCTS * r.length_m * C.DUCT_INR_PER_M
        duct_save = max(0, int(fut_m * C.REINSTATE_INR_PER_M[surface] - duct_cost)) if fut else 0
        detour = 0
        if current:
            detour = walk.detour(g) if r.hw in NARROW_CLASSES else 35  # wide roads: cross to the other footpath
        overdue_days = (C.AS_OF - end).days if r.status == "overdue" else 0
        settle = r.season == "last" and (C.AS_OF - end).days <= 365
        rows.append({
            "surface": surface, "reinstate_inr": int(r.length_m * C.REINSTATE_INR_PER_M[surface]),
            "crosses_cutoff": bool(current and end > C.MONSOON_CUTOFF), "starts_after_freeze": bool(current and start > C.NEW_DIG_FREEZE),
            "p_open_cutoff": round(p_open, 3), "months_since_concreted": months_since_cc,
            "redig_new_road": bool(months_since_cc is not None and months_since_cc * 30.4 <= C.REDIG_MONTHS * 30.4),
            "shops": n_shops, "schools": n_school, "health": n_health, "bus_stops_blocked": n_bus,
            "ambulance_route": bool(n_health and r.hw in MAJOR),
            "residents_250m": residents, "detour_m": detour, "strike": strike, "pipe_m": round(pipe_d),
            "shop_days": n_shops * r.duration_d, "people_days": residents * r.duration_d,
            "overdue_days": overdue_days, "settlement_watch": bool(settle),
            "poor_air_days": aqi.get(r.ward, {}).get("days_over_limit", 0),
            "known_lines": [f"{k['agency']} {k['utility']} {k['depth_m']} m ({k['year']})" for k in known],
            "drain_risk": drain, "exam_clash": exam,
            "spare_duct": {"future_digs": len(fut), "future_ids": [f.id for f in fut], "savings_inr": duct_save} if fut else None,
            "late": bool(r.actual_end is not None and (r.actual_end - end).days > C.LATE_GRACE_DAYS),
            "overrun_d": int((r.actual_end - end).days) if r.actual_end is not None else None,
        })
    return pd.concat([p.reset_index(drop=True), pd.DataFrame(rows)], axis=1)


# -------------------------------------------------------------------------------------- clashes
def clash_pairs(cur):
    geoms = cur.geometry.to_numpy()
    tree = STRtree(geoms)
    pairs = []
    for i, g in enumerate(geoms):
        for j in tree.query(g, predicate="dwithin", distance=100):
            if j <= i:
                continue
            a, b = cur.iloc[i], cur.iloc[j]
            shorter = min(a.geometry.length, b.geometry.length)
            ov50 = a.geometry.intersection(b.geometry.buffer(50)).length
            ov100 = a.geometry.intersection(b.geometry.buffer(100)).length
            need = min(max(80.0, 0.3 * shorter), 0.8 * shorter)  # real parallel overlap, not a junction touch
            if ov100 < need:
                continue
            first, second = (a, b) if a.start <= b.start else (b, a)
            gap = max(0, (second.start - first.planned_end).days)
            pairs.append({"a": a.id, "b": b.id, "gap_d": gap, "ov50": round(ov50), "ov100": round(ov100),
                          "need": round(need), "road_first": bool(first.agency == "bmc_rd" and second.agency != "bmc_rd")})
    return pd.DataFrame(pairs)


def compat(u1, u2):
    if u1 == u2:
        return "full"
    if "road" in (u1, u2):
        return "reinstate"
    return C.COMPAT.get(frozenset({u1, u2}), "reinstate")


def clusters(cur, pairs, allp):
    parent = {i: i for i in cur["id"]}

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x
    ok = pairs[(pairs["gap_d"] <= C.CLASH_WINDOW_DAYS) & (pairs["ov50"] >= pairs["need"])]
    for a, b in zip(ok["a"], ok["b"]):
        parent[find(a)] = find(b)
    groups = {}
    for i in cur["id"]:
        groups.setdefault(find(i), []).append(i)
    by_id = cur.set_index("id")
    hx = hexes()
    out = []
    for members in groups.values():
        if len(members) < 2:
            continue
        m = by_id.loc[members].sort_values("start")
        utils = [C.AGENCIES[a]["utility"] for a in m["agency"]]
        # duplicated trench metres: each later dig's overlap with everything dug before it
        dup, dup_full, dup_inr, seen = 0.0, 0.0, 0.0, None
        seen_utils = []
        for (_, r), u in zip(m.iterrows(), utils):
            if seen is not None:
                ov = r.geometry.intersection(seen.buffer(20)).length  # same strip of road
                dup += ov
                dup_inr += ov * C.REINSTATE_INR_PER_M[r.surface]
                if any(compat(u, s) == "full" for s in seen_utils):
                    dup_full += ov
            seen = r.geometry if seen is None else seen.union(r.geometry)
            seen_utils.append(u)
        rate = dup_inr / dup if dup else C.REINSTATE_INR_PER_M["asphalt"]
        low = dup_inr
        high = low + dup_full * C.EXCAVATION_INR_PER_M
        merged_d = math.ceil(m["duration_d"].max() * C.MERGED_DURATION_FACTOR)
        days_saved = max(0, int(m["duration_d"].sum() - merged_d))
        order = sorted(members, key=lambda i: DEPTH_ORDER.index(by_id.at[i, "agency"]))
        mstart = m["start"].min()
        if mstart < C.AS_OF:
            mstart = C.AS_OF + timedelta(days=14)
        mend = mstart + timedelta(days=merged_d)
        to_cut = (C.MONSOON_CUTOFF - mstart).days
        p_open_after = 1.0 if to_cut <= 0 else lognorm_sf(to_cut / merged_d, C.OVERRUN_MEDIAN, C.OVERRUN_SIGMA)
        union = unary_union(list(m.geometry))
        inter = hx.geometry.intersection(union).length
        shares = {h: round(float(v / inter.sum()), 4) for h, v in zip(hx["h3_id"], inter) if v > 0} if inter.sum() else {}
        shop_saved = int(m["shop_days"].sum() - m["shops"].max() * merged_d)
        people_saved = int(m["people_days"].sum() - m["residents_250m"].max() * merged_d)
        conflicts = [f"{C.AGENCIES[a]['utility']} + {C.AGENCIES[b]['utility']}"
                     for k, a in enumerate(m["agency"]) for b in list(m["agency"])[k + 1:]
                     if compat(C.AGENCIES[a]["utility"], C.AGENCIES[b]["utility"]) == "none"]
        segs = sorted({sid for x in m["segment_ids"] for sid in x})
        fut = future_utility_digs(allp, segs, exclude=set(members))
        seg_len = segments().set_index("sid")["len_m"].to_dict()
        fut_m = sum(sum(seg_len.get(sid, 0) for sid in set(f.segment_ids) & set(segs)) for f in fut)
        duct_rate = C.REINSTATE_INR_PER_M["cc"] if (m["surface"] == "cc").any() else C.REINSTATE_INR_PER_M["asphalt"]
        spare = None
        if fut:
            spare = {"ducts": C.SPARE_DUCTS, "future_digs": len(fut), "future_ids": [f.id for f in fut],
                     "savings_inr": max(0, int(fut_m * duct_rate - C.SPARE_DUCTS * union.length * C.DUCT_INR_PER_M))}
        out.append({
            "spare_ducts": spare,
            "members": list(m.index), "agencies": sorted(set(m["agency"])), "roads": sorted(set(m["road"])),
            "wards": sorted(set(m["ward"])), "segment_ids": sorted({s for x in m["segment_ids"] for s in x}),
            "windows": [[r.start.isoformat(), r.planned_end.isoformat()] for r in m.itertuples()],
            "span_days": int((m["start"].max() - m["start"].min()).days),
            "trench_m": int(sum(m["length_m"])), "dup_m": int(dup), "surface": "cc" if rate > 10_000 else "asphalt",
            "savings_inr": int((low + high) / 2), "savings_low_inr": int(low), "savings_high_inr": int(high),
            "closure_days_saved": days_saved, "shop_days_saved": max(0, shop_saved), "people_days_saved": max(0, people_saved),
            "redig_new_road": bool(m["redig_new_road"].any() or any(pairs[(pairs["a"].isin(members)) & pairs["road_first"]]["road_first"])),
            "crosses_cutoff_now": int(m["crosses_cutoff"].sum()), "p_open_cutoff_now": round(float(m["p_open_cutoff"].max()), 2),
            "merged": {"order": order, "start": mstart.isoformat(), "end": mend.isoformat(), "duration_d": merged_d,
                       "p_open_cutoff": round(p_open_after, 2), "shared_trench": dup_full > 0,
                       "compat_blocks": conflicts},
            "stories": sorted(set(m["story"].dropna())),
            "hex_shares": shares,
        })
    out.sort(key=lambda c: -c["savings_inr"])
    for k, c in enumerate(out):
        c["id"] = f"C-{k + 1:03d}"
    return out


# --------------------------------------------------------------------------------------- scoring
def pct(s):
    nz = s[s > 0]
    out = pd.Series(0.0, index=s.index)
    if len(nz):
        out[nz.index] = nz.rank(pct=True) * 100
    return out


def inr(x):
    return f"₹{x / 1e7:.2f} cr" if x >= 1e7 else f"₹{x / 1e5:.1f} lakh"


def hex_layer(cur, cls, aqi):
    hx = hexes()
    lengths = hx.geometry.apply(lambda h: cur.geometry.intersection(h).length).to_numpy()  # hex x permit matrix
    L = np.vstack(lengths) if lengths.ndim == 1 else lengths
    share = np.nan_to_num(L / cur.geometry.length.to_numpy()[None, :])
    m = pd.DataFrame(index=hx["h3_id"])
    m["ward"] = hx["ward"].to_numpy()
    m["trench_m"] = (L.sum(axis=1)).round()
    m["planned_digs"] = (L > 1).sum(axis=1)
    for col in ["shop_days", "people_days", "residents_250m"]:
        m[col] = (share * cur[col].to_numpy()[None, :]).sum(axis=1).round()
    m["monsoon_open_m"] = (L * cur["p_open_cutoff"].to_numpy()[None, :]).sum(axis=1).round()
    m["redig_m"] = (L * cur["redig_new_road"].to_numpy()[None, :]).sum(axis=1).round()
    m["strike_digs"] = ((L > 1) * cur["strike"].apply(bool).to_numpy()[None, :]).sum(axis=1)
    m["overdue_digs"] = ((L > 1) * (cur["status"] == "overdue").to_numpy()[None, :]).sum(axis=1)
    m["waste_inr"] = 0.0
    m["closure_days_saved"] = 0.0
    m["clusters"] = [[] for _ in range(len(m))]
    for c in cls:
        for h, f in c["hex_shares"].items():
            m.at[h, "waste_inr"] += c["savings_inr"] * f
            m.at[h, "closure_days_saved"] += c["closure_days_saved"] * f
            m.at[h, "clusters"].append(c["id"])
    m["poor_air_days"] = m["ward"].map(lambda w: aqi.get(w, {}).get("days_over_limit", 0))
    comp = pd.DataFrame(index=m.index)
    comp["waste"] = pct(m["waste_inr"])
    comp["disruption"] = (pct(m["shop_days"]) + pct(m["people_days"])) / 2
    risk_raw = m["monsoon_open_m"] + m["redig_m"] + 400 * (m["strike_digs"] + m["overdue_digs"])
    comp["risk"] = pct(risk_raw)
    m["score"] = np.where(m["trench_m"] > 0, (0.4 * comp["waste"] + 0.3 * comp["disruption"] + 0.3 * comp["risk"]), 0).round()
    return m, comp, risk_raw


def reasons_for(h, row, cur, cls_by_id):
    out = []  # (weight, sentence)
    for cid in row["clusters"]:
        c = cls_by_id[cid]
        k = len(c["members"])
        names = " · ".join(C.AGENCIES[a]["name"].split(" (")[0] for a in c["agencies"])
        out.append((c["savings_inr"], f"{c['roads'][0]}: dug {k} times in {c['span_days'] + 1} days ({names}). Merging saves {inr(c['savings_inr'])} and {c['closure_days_saved']} closure days"))
    here = cur[cur["id"].isin(row["_permits"])]
    for r in here[here["redig_new_road"]].itertuples():
        out.append((5e6, f"{r.road} was concreted {r.concreted_on:%b %Y}; {C.AGENCIES[r.agency]['name'].split(' (')[0]} digs it up {r.months_since_concreted:.0f} months later"))
    if row["monsoon_open_m"] > 50:
        out.append((row["monsoon_open_m"] * 4000, f"{int(row['monsoon_open_m'])} m of trench likely still open when the rain arrives on 31 May"))
    for r in here[here["status"] == "overdue"].itertuples():
        out.append((4e6, f"Trench on {r.road} is {r.overdue_days} days past its deadline, {r.schools} schools within 200 m"))
    for r in here[here["strike"].apply(bool)].itertuples():
        out.append((3e6, f"{C.AGENCIES[r.agency]['name'].split(' (')[0]} dig on {r.road} is {r.strike[0]}"))
    for r in here[here["drain_risk"].notna()].itertuples():
        out.append((3.5e6, f"{C.AGENCIES[r.agency]['name'].split(' (')[0]} trench on {r.road} is open in May within {C.DRAIN_BUFFER_M} m of {r.drain_risk}, a known waterlogging spot: spoil washes into the drains"))
    for r in here[here["exam_clash"]].itertuples():
        out.append((2e6, f"{r.road} is dug during the SSC/HSC board exams with {r.schools} school{'s' if r.schools != 1 else ''} within 200 m"))
    if row["shop_days"] > 0:
        out.append((row["shop_days"] * 500, f"{int(row['shop_days']):,} shop-days of trench outside shopfronts"))
    out.sort(key=lambda x: -x[0])
    seen, res = set(), []
    for _, s in out:
        if s not in seen:
            seen.add(s)
            res.append(s)
    return res[:4] or ["No digs planned here this season"]


def spare_duct_total(p, cur):
    """Season total, each avoided future dig counted once: its reinstatement over the stretch the ducts cover,
    minus the cost of laying the ducts in this season's open trenches."""
    seg_len = segments().set_index("sid")["len_m"].to_dict()
    carriers = cur[cur["spare_duct"].apply(bool)]
    covered = set(sid for ids in carriers["segment_ids"] for sid in ids)
    fut_ids = {fid for d in carriers["spare_duct"] for fid in d["future_ids"]}
    by_id = p.set_index("id")
    saved = 0.0
    for fid in fut_ids:
        f = by_id.loc[fid]
        m = sum(seg_len.get(sid, 0) for sid in set(f["segment_ids"]) & covered)
        saved += m * C.REINSTATE_INR_PER_M[f["surface"]]
    duct_cost = sum(C.SPARE_DUCTS * L * C.DUCT_INR_PER_M for L in carriers["length_m"])
    return int(max(0, saved - duct_cost))


def residents_union(cur):
    hx = hexes()
    zone = cur.geometry.buffer(C.PEOPLE_BUFFER_M).union_all()
    return int((hx["population"] * hx.geometry.intersection(zone).area / hx["hex_area"]).sum())


# ------------------------------------------------------------------------------------------ main
def main():
    C.DETAIL.mkdir(parents=True, exist_ok=True)
    aqi = aqi_by_ward()
    permits = pd.read_pickle(INTERIM / "permits.pkl")
    print("per-permit metrics (walk detours take a minute) ...")
    p = gpd.GeoDataFrame(permit_metrics(permits, aqi), geometry="geometry", crs=C.METRIC_CRS)
    cur = p[p["season"] == "current"].reset_index(drop=True)
    pairs = clash_pairs(cur)
    cls = clusters(cur, pairs, p)
    cls_by_id = {c["id"]: c for c in cls}
    print(f"{len(pairs)} clash pairs, {len(cls)} clusters")

    m, comp, risk_raw = hex_layer(cur, cls, aqi)
    hx = hexes()
    permit_hex = {h: [] for h in hx["h3_id"]}
    for h, geom in zip(hx["h3_id"], hx.geometry):
        permit_hex[h] = list(cur.loc[cur.geometry.intersects(geom), "id"])
    m["_permits"] = pd.Series(permit_hex)

    layer_out = {}
    for h, row in m.iterrows():
        layer_out[h] = {
            "score": int(row["score"]),
            "metrics": {
                "simulated": True, "planned_digs": int(row["planned_digs"]), "trench_m": int(row["trench_m"]),
                "overlapping_clusters": len(row["clusters"]), "mergeable_savings_inr": int(row["waste_inr"]),
                "closure_days_saved": int(row["closure_days_saved"]), "shop_days": int(row["shop_days"]),
                "people_days": int(row["people_days"]), "monsoon_open_m": int(row["monsoon_open_m"]),
                "redig_new_road_m": int(row["redig_m"]), "strike_risk_digs": int(row["strike_digs"]),
                "overdue_digs": int(row["overdue_digs"]), "poor_air_days_30d": int(row["poor_air_days"]),
                "components": {k: round(float(comp.at[h, k]), 1) for k in comp.columns},
                "risk_raw": round(float(risk_raw[h]), 1),
            },
            "reasons": reasons_for(h, row, cur, cls_by_id),
            "clusters": [{k: cls_by_id[c][k] for k in ("id", "segment_ids", "agencies", "windows", "savings_inr", "closure_days_saved")}
                         | {"segment_ids": cls_by_id[c]["segment_ids"][:40]} for c in row["clusters"]],
        }
    for h, ward in zip(hx["h3_id"], hx["ward"]):
        if ward not in C.COVERED_WARDS:
            layer_out[h] = {"score": None, "metrics": {"no_data": True, "simulated": False, "ward": ward},
                            "reasons": [f"No roadwork data for ward {ward} yet"], "clusters": []}
    (C.OUT / "layer_digonce.json").write_text(json.dumps(layer_out, ensure_ascii=False, indent=1), encoding="utf-8")

    # permits.geojson
    pg = to_wgs(p.drop(columns=["segment_pos"]))
    for col in ["start", "planned_end", "concreted_on", "actual_end"]:
        pg[col] = pg[col].apply(lambda d: d.isoformat() if d is not None else None)
    pg["agency_name"] = pg["agency"].map(lambda a: C.AGENCIES[a]["name"])
    pg["utility"] = pg["agency"].map(lambda a: C.AGENCIES[a]["utility"])
    pg["simulated"] = True
    pg["cluster"] = pg["id"].map({mid: c["id"] for c in cls for mid in c["members"]})
    pg["segment_ids"] = pg["segment_ids"].apply(list)
    (C.DETAIL / "permits.geojson").write_text(pg.to_json(drop_id=True, ensure_ascii=False), encoding="utf-8")

    # clusters.json
    (C.DETAIL / "clusters.json").write_text(json.dumps({
        "params": {"distance_m": C.CLASH_DISTANCE_M, "window_d": C.CLASH_WINDOW_DAYS},
        "clusters": cls, "pairs": pairs.to_dict("records")}, ensure_ascii=False), encoding="utf-8")

    # roads.geojson (permit check)
    s = segments()
    cur_buf = cur[["id", "geometry"]].copy()
    near = gpd.sjoin(s[["sid", "geometry"]], cur_buf.set_geometry(cur_buf.buffer(C.CLASH_DISTANCE_M)), predicate="intersects")
    near_map = near.groupby("sid")["id"].apply(list).to_dict()
    concreted = json.loads((INTERIM / "concreted.json").read_text()) if (INTERIM / "concreted.json").exists() else {}
    shops, pipes = layer("shops"), layer("pipelines").union_all()
    shop_tree = STRtree(shops.geometry.to_numpy())
    school_tree = STRtree(layer("schools").geometry.to_numpy())
    led = build_ledger(p)
    spots = flood_spots()
    hx = hexes()
    rows = []
    for r in s.itertuples():
        g = r.geometry
        inter = hx.geometry.intersection(g.buffer(C.PEOPLE_BUFFER_M)).area
        rows.append({"sid": r.sid, "name": C.ROAD_ALIASES.get(r.name, r.name) if isinstance(r.name, str) else None, "hw": r.hw, "ward": r.ward,
                     "len_m": round(r.len_m), "concreted_on": concreted.get(r.sid),
                     "near": near_map.get(r.sid, []), "pipe_m": int(g.distance(pipes)),
                     "shops": len(shop_tree.query(g, predicate="dwithin", distance=C.SHOP_BUFFER_M)),
                     "residents": int((hx["population"] * inter / hx["hex_area"]).sum()),
                     "schools": len(school_tree.query(g, predicate="dwithin", distance=C.EXAM_SCHOOL_M)),
                     "known_lines": [f"{k['agency']} {k['utility']} {k['depth_m']} m ({k['year']})" for k in known_under(led, [r.sid])],
                     "flood_spot": (lambda dd: spots.iloc[int(dd.values.argmin())]["name"] if len(dd) and dd.min() <= C.DRAIN_BUFFER_M else None)(spots.geometry.distance(g)) if len(spots) else None})
    rg = to_wgs(gpd.GeoDataFrame(rows, geometry=list(s.geometry), crs=C.METRIC_CRS))
    (C.DETAIL / "roads.geojson").write_text(rg.to_json(drop_id=True, ensure_ascii=False), encoding="utf-8")

    # context.geojson
    ctx = []
    rail = layer("rail")
    metro = rail[rail["railway"].isin(["subway", "construction"])].copy()
    metro["kind"] = "metro"
    ctx.append(metro[["kind", "name", "geometry"]])
    pp = layer("pipelines")
    pp["kind"] = "pipeline"
    ctx.append(pp[["kind", "name", "geometry"]])
    for name, kind in [("schools", "school"), ("health", "health"), ("bus_stops", "bus_stop")]:
        f = layer(name)
        f["kind"] = kind
        ctx.append(f[["kind", "name", "geometry"]] if "name" in f else f.assign(name=None)[["kind", "name", "geometry"]])
    cg = to_wgs(gpd.GeoDataFrame(pd.concat(ctx, ignore_index=True), crs=C.METRIC_CRS))
    cg = cg[cg.geometry.geom_type.isin(["Point", "LineString", "MultiLineString"])]
    (C.DETAIL / "context.geojson").write_text(cg.to_json(drop_id=True, ensure_ascii=False), encoding="utf-8")

    # summary.json
    k = {
        "permits_this_season": int(len(cur)), "trench_km": round(cur["length_m"].sum() / 1000, 1),
        "clusters": len(cls), "digs_in_clusters": int(sum(len(c["members"]) for c in cls)),
        "savings_inr": int(sum(c["savings_inr"] for c in cls)), "savings_low_inr": int(sum(c["savings_low_inr"] for c in cls)),
        "savings_high_inr": int(sum(c["savings_high_inr"] for c in cls)),
        "closure_days_saved": int(sum(c["closure_days_saved"] for c in cls)),
        "shop_days_saved": int(sum(c["shop_days_saved"] for c in cls)),
        "redig_new_road": int(cur["redig_new_road"].sum()),
        "cross_cutoff_planned": int(cur["crosses_cutoff"].sum()),
        "expected_open_on_cutoff": round(float(cur["p_open_cutoff"].sum()), 1),
        "expected_open_m_on_cutoff": int((cur["p_open_cutoff"] * cur["length_m"]).sum()),
        "after_freeze_starts": int(cur["starts_after_freeze"].sum()),
        "strike_risk_digs": int(cur["strike"].apply(bool).sum()), "overdue": int((cur["status"] == "overdue").sum()),
        "deemed_approvals": int((cur["approval"] == "deemed").sum()),
        "settlement_watch": int(p["settlement_watch"].sum()),
        "shop_days": int(cur["shop_days"].sum()), "residents_near_digs": residents_union(cur),
        "schools_near_digs": int(cur["schools"].sum()), "ambulance_routes": int(cur["ambulance_route"].sum()),
        "drain_risk_digs": int(cur["drain_risk"].notna().sum()), "exam_clash_digs": int(cur["exam_clash"].sum()),
        "spare_duct_digs": int(cur["spare_duct"].apply(bool).sum()),
        "spare_duct_future_digs": len({fid for d in cur["spare_duct"] if d for fid in d["future_ids"]}),
        "spare_duct_savings_inr": spare_duct_total(p, cur),
        "known_lines_digs": int(cur["known_lines"].apply(bool).sum()),
    }
    hist = p[p["actual_end"].notna()]
    contractors = []
    for name, g in hist.groupby("contractor"):
        now = cur[cur["contractor"] == name]
        contractors.append({"name": name, "past_digs": int(len(g)), "late": int(g["late"].sum()),
                            "late_share": round(float(g["late"].mean()), 2),
                            "median_overrun_d": int(g["overrun_d"].median()), "overdue_now": int((now["status"] == "overdue").sum()),
                            "this_season": int(len(now))})
    contractors.sort(key=lambda c: -c["late_share"])
    spots_out = [{"name": r["name"], "lnglat": list(r["lnglat"]), "ward": r.get("ward"), "source": r.get("source")}
                 for r in json.loads(C.FLOOD_SPOTS_FILE.read_text(encoding="utf-8"))["spots"]] if C.FLOOD_SPOTS_FILE.exists() else []
    summary = {
        "as_of": C.AS_OF.isoformat(), "season_start": C.SEASON_START.isoformat(), "cutoff": C.MONSOON_CUTOFF.isoformat(),
        "freeze": C.NEW_DIG_FREEZE.isoformat(), "days_to_cutoff": (C.MONSOON_CUTOFF - C.AS_OF).days,
        "simulated": True, "kpis": k, "aqi": aqi, "wards": {w: l for w, l in zip(wards()["ward"], wards()["label"])},
        "agencies": C.AGENCIES, "compat": {"|".join(sorted(x)): v for x, v in C.COMPAT.items()},
        "rates": {"reinstate_inr_per_m": C.REINSTATE_INR_PER_M, "excavation_inr_per_m": C.EXCAVATION_INR_PER_M,
                  "merged_duration_factor": C.MERGED_DURATION_FACTOR, "overrun_median": C.OVERRUN_MEDIAN,
                  "overrun_sigma": C.OVERRUN_SIGMA, "redig_months": C.REDIG_MONTHS},
        "stories": sorted(set(cur["story"].dropna())), "sources": C.SOURCES,
        "population_source": str(hexes()["population_source"].iloc[0]) if "population_source" in hexes() else "data/out/areas.geojson",
        "contractors": contractors, "flood_spots": spots_out,
        "exam_window": [C.EXAM_WINDOW[0].isoformat(), C.EXAM_WINDOW[1].isoformat()],
        "drain_watch": [C.DRAIN_WATCH[0].isoformat(), C.DRAIN_WATCH[1].isoformat()],
        "ducts": {"count": C.SPARE_DUCTS, "inr_per_m": C.DUCT_INR_PER_M, "future_seasons": C.FUTURE_SEASONS},
        "bbox": list(to_wgs(wards()).total_bounds),
    }
    (C.DETAIL / "summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=1, default=str), encoding="utf-8")
    print(json.dumps(k, indent=1))
    top = sorted(((h, v) for h, v in layer_out.items() if v["score"] is not None), key=lambda kv: -kv[1]["score"])[:3]
    for h, v in top:
        print(h, v["score"], v["reasons"][:2])


if __name__ == "__main__":
    main()
