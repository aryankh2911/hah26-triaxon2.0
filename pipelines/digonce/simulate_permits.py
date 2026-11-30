"""SIMULATED dig permits on REAL OpenStreetMap roads for wards K/E, H/E and L.

Nothing here is a real permit. The patterns are real:
- BMC road works (concretisation / resurfacing) incl. the real L-ward tender AE-138 road list
- MGL PNG expansion in neighbourhood sweeps, deemed approval, season extended to 30 June
- MMRDA utility diversions along real Metro alignments (OSM)
- BMC water works along the real Tansa trunk pipeline (OSM)
- the pre-monsoon rush: most digs start Jan-May
Deterministic (seed in config.py). Output: data/interim/digonce/permits.pkl
"""
from datetime import date, timedelta

import geopandas as gpd
import numpy as np
import pandas as pd
from shapely import STRtree

from config import (CONTRACTOR_OVERRUN, ROAD_ALIASES, AGENCIES, AS_OF, LAST_SEASON_START, METRIC_CRS, ROOT, SEASON_START, SEED)
from model import NARROW_CLASSES, chain, layer, match_road, segments

INTERIM = ROOT / "data" / "interim" / "digonce"

AE138 = ["Solaris Road", "Premnagar Road", "Raheja Vihar Road", "Shetty Chemical road", "Kailash Puram Road",
         "90 Ft Road", "Loyalka Compound Road", "A H Wadia road", "Sonapur lane road", "Father Peter Parera Road",
         "MHADA Colony road", "Pipe road", "Sunder Nagar Road", "Gopal Sharma College Road"]

# per agency: (count this season, duration days range, length m range, road-class weights)
PLAN = {  # calibrated: ~70 km of trench per season in 3 of 24 wards (BMC city refilling budget ~Rs 583 cr)
    "telecom": (26, (7, 21), (250, 800), {"primary": 3, "secondary": 3, "tertiary": 2}),
    "mgl":     (40, (15, 45), (150, 600), {"tertiary": 3, "residential": 4, "secondary": 1}),
    "aeml":    (22, (20, 60), (150, 500), {"primary": 2, "secondary": 3, "tertiary": 2}),
    "bmc_hyd": (14, (30, 90), (200, 700), {"primary": 2, "secondary": 2, "tertiary": 1}),
    "bmc_swd": (14, (45, 110), (120, 400), {"tertiary": 2, "residential": 2, "secondary": 1}),
    "mmrda":   (10, (60, 150), (200, 500), {}),
    "bmc_rd":  (20, (45, 120), (300, 900), {"secondary": 2, "tertiary": 3, "residential": 1}),
}
CONTRACTORS = list(CONTRACTOR_OVERRUN)  # same order as before: keeps the seed stable


def season_start_date(rng, season_start, agency):
    """Pre-monsoon rush: 25% Oct-Dec, 55% Jan-Apr, 20% May (MGL can go into June)."""
    r = rng.random()
    if r < 0.25:
        off = rng.integers(0, 92)
    elif r < 0.80:
        off = rng.integers(92, 212)
    else:
        off = rng.integers(212, 243 if agency != "mgl" else 268)
    return season_start + timedelta(days=int(off))


def pick_positions(rng, segs, weights, n):
    w = segs["hw"].map(weights).fillna(0).to_numpy(float) * segs["len_m"].to_numpy()
    w = w / w.sum()
    return rng.choice(segs.index.to_numpy(), size=n, replace=False, p=w)


def near(segs, geom, dist):
    return segs.index[segs.geometry.distance(geom) <= dist]


def make(agency, positions, start, dur, rng, season, story=None, approval="normal", side=None):
    s = segments()
    hw = s.loc[positions[0], "hw"]
    return {
        "agency": agency, "season": season, "story": story,
        "segment_pos": list(map(int, positions)),
        "start": start, "planned_end": start + timedelta(days=int(dur)), "duration_d": int(dur),
        "approval": approval,
        "side": side or ("carriageway" if hw not in NARROW_CLASSES else "full_width"),
        "contractor": CONTRACTORS[int(rng.integers(len(CONTRACTORS)))],
        "depth_m": AGENCIES[agency]["depth_m"],
    }


def stretch_on(name, ward, target_m, rng, near_geom=None):
    s = segments()
    cand = s[(s["name"] == name) & (s["ward"] == ward)]
    if near_geom is not None:
        cand = cand.iloc[np.argsort(cand.geometry.distance(near_geom).to_numpy())[:3]]
    if cand.empty:
        return None
    pos = int(cand.index[int(rng.integers(len(cand)))])
    picked, _ = chain(pos, target_m, rng)
    return picked


def main():
    rng = np.random.default_rng(SEED)
    s = segments()
    metro = layer("rail")
    metro = metro[metro["railway"].isin(["subway", "construction"])].union_all()
    pipes = layer("pipelines").union_all()
    permits = []

    # --- 1. Concreting history (last season) and this season's BMC road works -----------------
    concreted = {}  # segment pos -> date concreted
    l_names = sorted(set(s.loc[s["ward"] == "L", "name"].dropna()))
    for road in AE138:
        m, _ = match_road(road, l_names)
        if not m:
            continue
        idx = s.index[(s["name"] == m) & (s["ward"] == "L")]
        start = date(2027, 1, 5) + timedelta(days=int(rng.integers(0, 60)))
        permits.append(make("bmc_rd", list(idx), start, int(rng.integers(45, 90)), rng, "current",
                            story="BMC tender AE-138 (real road list): resurfacing"))
    pos_last = pick_positions(rng, s, {"primary": 2, "secondary": 3, "tertiary": 2}, 60)
    for p in pos_last:
        picked, _ = chain(int(p), rng.integers(300, 1200), rng)
        when = date(2026, 1, 10) + timedelta(days=int(rng.integers(0, 130)))
        for q in picked:
            concreted.setdefault(q, when)
    n_rd = PLAN["bmc_rd"][0] - len(permits)
    for p in pick_positions(rng, s, PLAN["bmc_rd"][3], n_rd):
        picked, _ = chain(int(p), rng.integers(*PLAN["bmc_rd"][2]), rng)
        permits.append(make("bmc_rd", picked, season_start_date(rng, SEASON_START, "bmc_rd"),
                            rng.integers(*PLAN["bmc_rd"][1]), rng, "current"))

    # --- 2. Utilities this season -----------------------------------------------------------------
    for agency in ["telecom", "aeml", "bmc_hyd", "bmc_swd"]:
        n, dur, length, weights = PLAN[agency]
        pool = s
        if agency == "bmc_hyd":  # half of water works hug the Tansa trunk main
            n_pipe = n // 2
            close = s.loc[near(s, pipes, 60)]
            for p in rng.choice(close.index.to_numpy(), size=min(n_pipe, len(close)), replace=False):
                picked, _ = chain(int(p), rng.integers(*length), rng, same_name=False)
                permits.append(make(agency, picked, season_start_date(rng, SEASON_START, agency),
                                    rng.integers(*dur), rng, "current"))
            n -= n_pipe
        for p in pick_positions(rng, pool, weights, n):
            picked, _ = chain(int(p), rng.integers(*length), rng)
            permits.append(make(agency, picked, season_start_date(rng, SEASON_START, agency),
                                rng.integers(*dur), rng, "current"))

    # MGL: neighbourhood sweeps around 8 centres; deemed approval (BMC circular)
    n, dur, length, weights = PLAN["mgl"]
    centres = pick_positions(rng, s, {"tertiary": 1, "residential": 1}, 8)
    for c in centres:
        c_geom = s.at[int(c), "geometry"].centroid
        local = s.loc[near(s, c_geom, 700)]
        local = local[local["hw"].isin(weights)]
        sweep_start = SEASON_START + timedelta(days=int(rng.integers(60, 200)))
        for k, p in enumerate(rng.choice(local.index.to_numpy(), size=min(n // 8, len(local)), replace=False)):
            picked, _ = chain(int(p), rng.integers(*length), rng)
            permits.append(make("mgl", picked, sweep_start + timedelta(days=int(k * rng.integers(4, 12))),
                                rng.integers(*dur), rng, "current", approval="deemed"))

    # MMRDA utility diversions along real metro alignments
    n, dur, length, _ = PLAN["mmrda"]
    close = s.loc[near(s, metro, 60)]
    close = close[close["hw"].isin(["primary", "secondary", "tertiary"])]
    for p in rng.choice(close.index.to_numpy(), size=min(n, len(close)), replace=False):
        picked, _ = chain(int(p), rng.integers(*length), rng)
        permits.append(make("mmrda", picked, season_start_date(rng, SEASON_START, "mmrda"), rng.integers(*dur), rng, "current"))

    # --- 3. Hero stories (deterministic, real road names) -----------------------------------------
    lbs = stretch_on("Lal Bahadur Shastri Marg", "L", 650, rng)
    if lbs:
        for q in lbs:
            concreted[q] = date(2026, 3, 14)
        story = "LBS Marg, Kurla: concreted March 2026, then dug up by four agencies"
        permits += [
            make("mgl", lbs, date(2027, 1, 12), 38, rng, "current", story, approval="deemed"),
            make("aeml", lbs, date(2027, 2, 25), 44, rng, "current", story),
            make("telecom", lbs, date(2027, 3, 20), 16, rng, "current", story),
            make("bmc_hyd", lbs, date(2027, 4, 15), 66, rng, "current", story),
        ]
    akr = stretch_on("Mathuradas Vasanji Road (Andheri Kurla Road)", "K/E", 700, rng, near_geom=metro)
    if akr:
        story = "Andheri-Kurla Road: Metro diversion, water and gas in one spring"
        permits += [
            make("mmrda", akr, date(2027, 1, 20), 120, rng, "current", story),
            make("bmc_hyd", akr, date(2027, 3, 1), 75, rng, "current", story),
            make("mgl", akr, date(2027, 4, 20), 40, rng, "current", story, approval="deemed"),
        ]
    scl = stretch_on("Bandra Kurla Complex Road", "H/E", 800, rng)
    if scl:
        story = "BKC Road: fibre and power cables 30 days apart"
        permits += [make("telecom", scl, date(2027, 2, 2), 14, rng, "current", story),
                    make("aeml", scl, date(2027, 3, 4), 45, rng, "current", story)]
    ninety = s.index[(s["name"] == "90 Feet Road") & (s["ward"] == "L")]
    if len(ninety):
        story = "90 Feet Road: resurfaced under AE-138, then MGL digs it up"
        permits.append(make("mgl", list(ninety[: max(3, len(ninety) // 2)]), date(2027, 4, 2), 30, rng,
                            "current", story, approval="deemed"))
    sahar = stretch_on("Sahar Road", "K/E", 450, rng)
    if sahar:
        p = make("aeml", sahar, date(2026, 10, 6), 35, rng, "current",
                 "Sahar Road: trench past its deadline next to a school")
        p["overdue_open"] = True
        permits.append(p)

    # --- 4. Last season's digs (all completed): for aftercare / settlement watch -------------------
    for p in pick_positions(rng, s, {"primary": 2, "secondary": 3, "tertiary": 3, "residential": 2}, 90):
        agency = rng.choice(["telecom", "mgl", "aeml", "bmc_hyd", "bmc_swd"], p=[0.25, 0.3, 0.2, 0.15, 0.1])
        picked, _ = chain(int(p), rng.integers(*PLAN[agency][2]), rng)
        start = season_start_date(rng, LAST_SEASON_START, agency)
        permits.append(make(str(agency), picked, start, rng.integers(*PLAN[agency][1]), rng, "last"))

    # --- 5. Status as of AS_OF --------------------------------------------------------------------
    df = pd.DataFrame(permits)
    df = df.sort_values(["season", "start", "agency"], ascending=[False, True, True]).reset_index(drop=True)
    df["id"] = [f"P-{i + 1:04d}" for i in range(len(df))]
    status = []
    for r in df.itertuples():
        if r.season == "last" or r.planned_end < AS_OF and not getattr(r, "overdue_open", False) and rng.random() > 0.3:
            status.append("completed")
        elif r.start > AS_OF:
            status.append("planned")
        elif r.planned_end < AS_OF:
            status.append("overdue")
        else:
            status.append("active")
    df["status"] = status
    # actual finish for completed digs (simulated from each contractor's typical overrun)
    actual = []
    for r in df.itertuples():
        if r.status == "completed":
            x = float(np.exp(np.log(CONTRACTOR_OVERRUN[r.contractor]) + 0.3 * rng.standard_normal()))
            actual.append(r.start + timedelta(days=int(round(r.duration_d * max(x, 0.8)))))
        else:
            actual.append(None)
    df["actual_end"] = actual
    df["concreted_on"] = [max((concreted.get(q) for q in r if q in concreted), default=None) for r in df["segment_pos"]]
    df["geometry"] = [s.loc[r, "geometry"].union_all() for r in df["segment_pos"]]
    df["segment_ids"] = [list(s.loc[r, "sid"]) for r in df["segment_pos"]]
    named = s[s["name"].notna()]
    named_tree = STRtree(named.geometry.to_numpy())

    def road_name(r):
        if s.loc[r, "name"].notna().any():
            return s.loc[r, "name"].dropna().mode().iloc[0]
        g = s.loc[r, "geometry"].union_all()
        k = named_tree.nearest(g)
        return f"Lane off {ROAD_ALIASES.get(named.iloc[k]['name'], named.iloc[k]['name'])}" if g.distance(named.geometry.iloc[k]) < 250 else "Unnamed lane"
    df["road"] = [road_name(r) for r in df["segment_pos"]]
    df["road"] = df["road"].map(lambda n: ROAD_ALIASES.get(n, n))
    df["ward"] = [s.loc[r, "ward"].mode().iloc[0] for r in df["segment_pos"]]
    df["hw"] = [s.loc[r, "hw"].mode().iloc[0] for r in df["segment_pos"]]
    df["length_m"] = [round(float(s.loc[r, "len_m"].sum())) for r in df["segment_pos"]]
    df = df.drop(columns=[c for c in ["overdue_open"] if c in df])
    gdf = gpd.GeoDataFrame(df, geometry="geometry", crs=METRIC_CRS)

    # concreted history per segment, for the "before you sign" check
    INTERIM.mkdir(parents=True, exist_ok=True)
    pd.Series({s.at[k, "sid"]: v.isoformat() for k, v in concreted.items()}).to_json(INTERIM / "concreted.json")
    gdf.to_pickle(INTERIM / "permits.pkl")
    cur = gdf[gdf["season"] == "current"]
    print(f"{len(gdf)} permits ({len(cur)} this season); stories: {gdf['story'].dropna().nunique()}")
    print(cur.groupby("agency").size().to_dict(), cur.groupby("status").size().to_dict())


if __name__ == "__main__":
    main()
