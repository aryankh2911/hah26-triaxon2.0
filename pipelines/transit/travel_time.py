"""Idea 4: for every H3 hex in the demo wards, door-to-door transit time to each job site at
05:00, 11:00 and 00:30, with an auto-rickshaw fallback when transit is missing or absurdly slow.

Routing: Connection Scan Algorithm (earliest arrival) over build_network.py's timetable,
plus walking access/egress (<= MAX_ACCESS_WALK_M) and stop-to-stop transfer walks.

Outputs
  data/out/layer_transit.json             contract file (score, metrics, reasons per h3_id)
  data/interim/transit/od_times.csv       every hex x site x scenario result
  data/interim/transit/preview.html       quick map to eyeball the scores

Run: .venv/Scripts/python pipelines/transit/travel_time.py
"""
import json
import math
import time
from collections import defaultdict

import geopandas as gpd
import h3
import numpy as np
import pandas as pd
from shapely.geometry import mapping

import config as C

INF = float("inf")
WALK_M_PER_MIN = C.WALK_KMH * 1000 / 60
BOARD_SLACK_MIN = 1.0
SITE_WEIGHT = {"large": 2.0, "medium": 1.0}
RATIO_CAP = 4.0  # unreachable or > 4x counts as 4x


def to_xy(lat, lon):
    """Equirectangular metres around Mumbai; fine at city scale."""
    lat0 = math.radians(19.07)
    return (np.asarray(lon) * 111320 * math.cos(lat0), np.asarray(lat) * 110540)


def walk_min(dist_m):
    return dist_m * C.WALK_CIRCUITY / WALK_M_PER_MIN


def auto_trip(dist_m, t_min):
    km = dist_m * C.ROAD_CIRCUITY / 1000
    fare = C.AUTO_MIN_FARE + max(0.0, km - C.AUTO_MIN_KM) * C.AUTO_PER_KM
    if (t_min % 1440) < 300:
        fare *= 1 + C.AUTO_NIGHT_SURCHARGE
    return km / C.AUTO_KMH * 60, round(fare)


def hex_grid():
    wards = gpd.read_file(C.WARDS_FILE)
    rows = {}
    for _, w in wards.iterrows():
        for c in h3.geo_to_cells(mapping(w.geometry), C.H3_RES):
            lat, lon = h3.cell_to_latlng(c)
            rows.setdefault(c, {"h3_id": c, "ward": w["ward"], "lat": lat, "lon": lon})
    return pd.DataFrame(rows.values())


def neighbours(xa, ya, xb, yb, radius):
    """For each point in A, list (index in B, distance) within radius, via a grid hash."""
    cell = radius
    grid = defaultdict(list)
    for j, (x, y) in enumerate(zip(xb, yb)):
        grid[(int(x // cell), int(y // cell))].append(j)
    out = []
    for x, y in zip(xa, ya):
        cx, cy = int(x // cell), int(y // cell)
        cand = [j for dx in (-1, 0, 1) for dy in (-1, 0, 1) for j in grid.get((cx + dx, cy + dy), ())]
        if cand:
            cand = np.array(cand)
            d = np.hypot(xb[cand] - x, yb[cand] - y)
            keep = d <= radius
            out.append(list(zip(cand[keep].tolist(), d[keep].tolist())))
        else:
            out.append([])
    return out


def csa(t0, access, dep, arr, frm, to, trip, n_stops, n_trips, foot, stop_bound):
    """Earliest-arrival connection scan. access: [(stop, arrival_min)]. Returns arrival per stop."""
    best = [INF] * n_stops
    for s, t in access:
        if t < best[s]:
            best[s] = t
    for s, t in access:  # walking transfers from the access stops
        for s2, w in foot[s]:
            if t + w < best[s2]:
                best[s2] = t + w
    on_trip = bytearray(n_trips)
    start = int(np.searchsorted(dep, t0))
    end = int(np.searchsorted(dep, t0 + C.MAX_TRIP_MIN))
    D, A, F, T, R = (x[start:end].tolist() for x in (dep, arr, frm, to, trip))
    for i in range(len(D)):
        tr = R[i]
        if not on_trip[tr]:
            if best[F[i]] + BOARD_SLACK_MIN > D[i]:
                continue
            on_trip[tr] = 1
        a = A[i]
        s = T[i]
        if a < best[s]:
            best[s] = a
            for s2, w in foot[s]:
                if a + w < best[s2]:
                    best[s2] = a + w
        if (i & 8191) == 0 and D[i] > stop_bound(best):
            break
    return best


def main():
    t_start = time.time()
    net = np.load(C.INTERIM / "connections.npz")
    dep, arr, frm, to, trip = net["dep"], net["arr"], net["frm"], net["to"], net["trip"]
    stops = pd.read_csv(C.INTERIM / "stops.csv")
    sites = pd.read_csv(C.HERE / "job_sites.csv")
    hexes = hex_grid()
    n_stops, n_trips = len(stops), int(trip.max()) + 1

    sx, sy = to_xy(stops.lat, stops.lon)
    hx, hy = to_xy(hexes.lat, hexes.lon)
    jx, jy = to_xy(sites.lat, sites.lon)
    foot = [[(j, walk_min(d)) for j, d in nb if j != i]
            for i, nb in enumerate(neighbours(sx, sy, sx, sy, C.MAX_TRANSFER_WALK_M))]
    hex_access = neighbours(hx, hy, sx, sy, C.MAX_ACCESS_WALK_M)
    site_egress = neighbours(jx, jy, sx, sy, C.MAX_ACCESS_WALK_M)
    egress_stops = sorted({j for eg in site_egress for j, _ in eg})
    print(f"{len(hexes)} hexes, {len(sites)} sites, {n_stops:,} stops, {len(dep):,} connections; "
          f"hexes with no stop within {C.MAX_ACCESS_WALK_M} m: {sum(1 for a in hex_access if not a)}")

    def make_bound(t0):
        def bound(best):  # once every site is reached, later connections can't help
            worst = 0.0
            for eg in site_egress:
                m = min((best[j] + walk_min(d) for j, d in eg), default=INF)
                if m == INF:
                    return t0 + C.MAX_TRIP_MIN
                worst = max(worst, m)
            return worst
        return bound

    rows = []
    for hi, h in hexes.iterrows():
        for scen, t0 in C.SCENARIOS.items():
            access = [(j, t0 + walk_min(d)) for j, d in hex_access[hi]]
            best = csa(t0, access, dep, arr, frm, to, trip, n_stops, n_trips, foot, make_bound(t0))
            for si, s in sites.iterrows():
                direct = math.hypot(hx[hi] - jx[si], hy[hi] - jy[si])
                via = min((best[j] + walk_min(d) for j, d in site_egress[si]), default=INF)
                t_transit = via - t0
                if direct <= 1500:
                    t_transit = min(t_transit, walk_min(direct))
                reachable = t_transit <= C.MAX_TRIP_MIN
                auto_min, auto_fare = auto_trip(direct, t0)
                rows.append({"h3_id": h.h3_id, "ward": h.ward, "scenario": scen, "site": s["name"],
                             "category": s.category, "weight": SITE_WEIGHT.get(s.workers_hint, 1.0),
                             "transit_min": round(t_transit, 1) if reachable else None,
                             "auto_min": round(auto_min, 1), "auto_fare_inr": auto_fare})
        if hi % 10 == 0:
            print(f"  hex {hi + 1}/{len(hexes)}  ({time.time() - t_start:.0f}s)")
    od = pd.DataFrame(rows)
    od.to_csv(C.INTERIM / "od_times.csv", index=False)
    stops_near = {h.h3_id: len(hex_access[i]) for i, h in hexes.iterrows()}
    write_layer(od, hexes, stops_near)
    print(f"done in {time.time() - t_start:.0f}s")


def write_layer(od, hexes, stops_near=None):
    base = od[od.scenario == C.BASELINE].set_index(["h3_id", "site"]).transit_min
    out, per_hex = {}, []
    for hid, g in od.groupby("h3_id"):
        m = {"simulated": False, "model": "CSA on community GTFS; metro 2A/2B/7/9 headways draft"}
        if stops_near is not None:
            # 0 = no stop in the timetable data within walking distance: uninhabited land, or a gap in the feeds
            m["stops_within_walk"] = int(stops_near.get(hid, 0))
        reasons = []
        for scen in ("early_0500", "late_0030"):
            s = g[g.scenario == scen].copy()
            s["mid"] = [base.get((hid, x)) for x in s.site]
            ok = s.transit_min.notna() & s.mid.notna() & (s.mid > 0)
            s["ratio"] = RATIO_CAP
            s.loc[ok, "ratio"] = np.minimum(s.loc[ok, "transit_min"] / s.loc[ok, "mid"], RATIO_CAP)
            s["auto_only"] = s.transit_min.isna()
            tag = scen.split("_")[0]
            m[f"{tag}_ratio"] = round(float(np.average(s.ratio, weights=s.weight)), 2)
            m[f"{tag}_auto_only_sites"] = int(s.auto_only.sum())
            m[f"{tag}_median_min"] = None if s.transit_min.isna().all() else round(float(s.transit_min.median()), 1)
            stranded = s[s.auto_only]
            if len(stranded):
                w = stranded.sort_values("auto_fare_inr").iloc[len(stranded) // 2]
                when = "5am" if tag == "early" else "00:30"
                reasons.append((10 + len(stranded),
                                f"No transit at {when} to {len(stranded)} of {len(s)} job sites, "
                                f"e.g. {w.site}: ₹{w.auto_fare_inr} auto instead"))
            worst = s[ok].sort_values("ratio", ascending=False).head(1)
            if len(worst) and worst.ratio.iloc[0] >= 1.3:
                w = worst.iloc[0]
                when = "5am" if tag == "early" else "00:30"
                reasons.append((w.ratio, f"{when} trip to {w.site} takes {w.transit_min:.0f} min "
                                         f"vs {w.mid:.0f} min at 11am ({w.ratio:.1f}×)"))
        clean = lambda v: None if v is None or (isinstance(v, float) and math.isnan(v)) else v
        piv = g.pivot_table(index="site", columns="scenario", values="transit_min", aggfunc="first", dropna=False)
        fare = g[g.scenario == "late_0030"].set_index("site").auto_fare_inr
        m["sites"] = {site: {"min_0500": clean(piv.at[site, "early_0500"]) if "early_0500" in piv else None,
                             "min_1100": clean(piv.at[site, "midday_1100"]) if "midday_1100" in piv else None,
                             "min_0030": clean(piv.at[site, "late_0030"]) if "late_0030" in piv else None,
                             "auto_fare_0030_inr": int(fare.get(site, 0))}
                      for site in g.site.unique()}
        reasons = [t for _, t in sorted(reasons, key=lambda x: -x[0])][:3] or ["Transit at 5am and 00:30 is close to midday levels"]
        if m.get("stops_within_walk") == 0:
            reasons = [f"No transit stop within {C.MAX_ACCESS_WALK_M / 1000:.1f} km in the timetable data, at any time "
                       "(uninhabited land, or a gap in the bus feed)"]
            # Team rule (docs/expansion/FEASIBILITY.md): no real data → score null + no_data, never a number,
            # and kept out of the percentile ranking so it doesn't push other hexes around.
            m["no_data"] = True
        out[hid] = {"score": None, "metrics": m, "reasons": reasons}
        if not m.get("no_data"):
            per_hex.append({"h3_id": hid, "raw": 0.4 * m["early_ratio"] + 0.3 * m["late_ratio"]
                            + 0.3 * (m["early_auto_only_sites"] + m["late_auto_only_sites"]) / 10})
    raw = pd.DataFrame(per_hex).set_index("h3_id").raw
    pct = raw.rank(pct=True) * 100
    for hid in out:
        if hid in pct.index:
            out[hid]["score"] = int(round(pct[hid]))
    C.OUT.mkdir(parents=True, exist_ok=True)
    (C.OUT / "layer_transit.json").write_text(json.dumps(out, ensure_ascii=False, indent=1, allow_nan=False),
                                              encoding="utf-8")
    preview(out, hexes)


def preview(out, hexes):
    try:
        import folium
    except ImportError:
        return
    fmap = folium.Map(location=[hexes.lat.mean(), hexes.lon.mean()], zoom_start=13, tiles="OpenStreetMap")
    for hid, v in out.items():
        if v["score"] is None:  # no data: grey
            color = "#9e9e9e"
        else:
            r = v["score"] / 100
            color = f"#{int(255 * r):02x}{int(180 * (1 - r)):02x}40"
        poly = [list(p) for p in h3.cell_to_boundary(hid)]
        tip = f"score {v['score']}<br>" + "<br>".join(v["reasons"])
        folium.Polygon(poly, color=color, fill=True, fill_opacity=0.6, weight=1, tooltip=tip).add_to(fmap)
    fmap.save(str(C.INTERIM / "preview.html"))


if __name__ == "__main__":
    main()
