"""Idea 1: merge rail + metro + bus GTFS into one timetable of "connections" for one service day,
filling the metro lines that only publish first/last trains with draft headways (service_bands.csv).

A connection = one vehicle moving from one stop to the next: (dep_min, arr_min, from_stop, to_stop, trip).

Outputs (data/interim/transit/)
  stops.csv          stop_idx, stop_id, name, lat, lon, feed
  connections.npz    dep, arr (float32 minutes from service-day midnight), frm, to, trip (int32),
                     sorted by dep. Includes the next day's services before 06:00 shifted by +24h,
                     so a 00:30 departure sees the 04:00 first trains.
  network_summary.txt

Run: .venv/Scripts/python pipelines/transit/build_network.py [YYYYMMDD]   (default: a Wednesday)
"""
import re
import sys
from datetime import date, datetime, timedelta

import numpy as np
import pandas as pd

import config as C

FEEDS = C.RAW / "feeds"
DEFAULT_DAY = "20261202"  # Wednesday inside every feed's calendar


def to_min(s: pd.Series) -> np.ndarray:
    parts = s.str.split(":", expand=True).astype(float)
    return (parts[0] * 60 + parts[1] + parts[2] / 60).to_numpy()


def active_services(feed_dir, day: date) -> set:
    cal = pd.read_csv(feed_dir / "calendar.txt", dtype=str)
    dow = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"][day.weekday()]
    ds = day.strftime("%Y%m%d")
    on = set(cal[(cal[dow] == "1") & (cal.start_date <= ds) & (cal.end_date >= ds)].service_id)
    cd_path = feed_dir / "calendar_dates.txt"
    if cd_path.exists():
        cd = pd.read_csv(cd_path, dtype=str)
        cd = cd[cd.date == ds]
        on |= set(cd[cd.exception_type == "1"].service_id)
        on -= set(cd[cd.exception_type == "2"].service_id)
    return on


def load_feed(name, day):
    d = FEEDS / name
    trips = pd.read_csv(d / "trips.txt", dtype=str)
    st = pd.read_csv(d / "stop_times.txt", dtype=str,
                     usecols=["trip_id", "arrival_time", "departure_time", "stop_id", "stop_sequence"])
    stops = pd.read_csv(d / "stops.txt", dtype={"stop_id": str})
    routes = pd.read_csv(d / "routes.txt", dtype=str)
    services = active_services(d, day)
    trips = trips[trips.service_id.isin(services)]
    st = st[st.trip_id.isin(trips.trip_id)].copy()
    st["arr"] = to_min(st.arrival_time.fillna(st.departure_time))
    st["dep"] = to_min(st.departure_time.fillna(st.arrival_time))
    st["seq"] = st.stop_sequence.astype(int)
    st = st.sort_values(["trip_id", "seq"])
    freq = pd.read_csv(d / "frequencies.txt", dtype=str) if (d / "frequencies.txt").exists() else None
    return trips, st, stops, routes, freq


def shift_trip(tst: pd.DataFrame, new_start: float, new_id: str) -> pd.DataFrame:
    t = tst.copy()
    off = new_start - t.dep.iloc[0]
    t["arr"] += off
    t["dep"] += off
    t["trip_id"] = new_id
    return t


def expand_metro(trips, st, routes, freq):
    """L1/L3: expand frequencies.txt. Others: fill between *_first and *_last with service_bands headways."""
    bands = pd.read_csv(C.HERE / "service_bands.csv", dtype=str)
    bands["s"] = to_min(bands.start + ":00")
    bands["e"] = to_min(bands.end + ":00")
    label = (routes.route_short_name + " " + routes.route_long_name).set_axis(routes.route_id)
    by_trip = {k: g for k, g in st.groupby("trip_id")}
    out, notes = [], []

    if freq is not None:
        freq["s"], freq["e"] = to_min(freq.start_time), to_min(freq.end_time)
        freq["h"] = freq.headway_secs.astype(float) / 60
        for tid, g in freq.groupby("trip_id"):
            n = 0
            for _, b in g.iterrows():
                t = b.s
                while t < b.e:
                    out.append(shift_trip(by_trip[tid], t, f"{tid}@{t:.0f}"))
                    t += b.h
                    n += 1
            notes.append(f"  {tid}: {n} trips from frequencies.txt")
    freq_trips = set(freq.trip_id) if freq is not None else set()

    pattern = trips[~trips.trip_id.isin(freq_trips)].copy()
    pattern["key"] = pattern.trip_id.str.replace(r"_(first|last)$", "", regex=True)
    for key, g in pattern.groupby("key"):
        first = g[g.trip_id.str.endswith("_first")]
        last = g[g.trip_id.str.endswith("_last")]
        if first.empty or last.empty:  # short-working with a single published trip: keep as is
            for tid in g.trip_id:
                out.append(by_trip[tid])
            notes.append(f"  {key}: kept {len(g)} published trip(s), no headway fill")
            continue
        tmpl = by_trip[first.trip_id.iloc[0]]
        t0, t1 = tmpl.dep.iloc[0], by_trip[last.trip_id.iloc[0]].dep.iloc[0]
        lab = label[g.route_id.iloc[0]] + " "
        rule = next((r for r in bands.rule_id.unique()
                     if re.search(bands[bands.rule_id == r].route_regex.iloc[0], lab)), None)
        if rule is None:
            out += [by_trip[first.trip_id.iloc[0]], by_trip[last.trip_id.iloc[0]]]
            notes.append(f"  {key}: no service_bands rule matched '{lab.strip()}', kept first/last only")
            continue
        rb = bands[bands.rule_id == rule]
        t, n = t0, 0
        while t <= t1 + 1e-6:
            out.append(shift_trip(tmpl, t, f"{key}@{t:.0f}"))
            hw = rb[(rb.s <= t) & (rb.e > t)].headway_min
            t += float(hw.iloc[0]) if len(hw) else 10.0
            n += 1
        hhmm = lambda m: f"{int(m // 60):02d}:{int(m % 60):02d}"
        notes.append(f"  {key}: filled {n} trips {hhmm(t0)}-{hhmm(t1)} using rule '{rule}' (draft)")
    return pd.concat(out, ignore_index=True), notes


def connections_from(st: pd.DataFrame) -> pd.DataFrame:
    st = st.sort_values(["trip_id", "seq"]) if "seq" in st else st
    nxt = st.shift(-1)
    same = nxt.trip_id == st.trip_id
    c = pd.DataFrame({"dep": st.dep[same].to_numpy(), "arr": nxt.arr[same].to_numpy(),
                      "frm": st.stop_id[same].to_numpy(), "to": nxt.stop_id[same].to_numpy(),
                      "trip": st.trip_id[same].to_numpy()})
    return c[c.arr >= c.dep]


def main():
    day = datetime.strptime(sys.argv[1] if len(sys.argv) > 1 else DEFAULT_DAY, "%Y%m%d").date()
    summary = [f"Service day: {day} ({day.strftime('%A')})"]
    all_c, all_stops = [], []
    for name in ["rail", "metro", "bus"]:
        frames = []
        for d, shift in [(day, 0.0), (day + timedelta(days=1), 1440.0)]:
            trips, st, stops, routes, freq = load_feed(name, d)
            if name == "metro":
                st, notes = expand_metro(trips, st, routes, freq)
                st["seq"] = st.groupby("trip_id").cumcount()
                if shift == 0:
                    summary += ["Metro gap fill:"] + notes
            c = connections_from(st)
            if shift:
                c = c[c.dep < 360].copy()  # next morning's early services only
                c["trip"] = "n:" + c.trip
            c["dep"] += shift
            c["arr"] += shift
            frames.append(c)
        c = pd.concat(frames, ignore_index=True)
        c["frm"] = name[0] + ":" + c.frm
        c["to"] = name[0] + ":" + c.to
        c["trip"] = name[0] + ":" + c.trip
        all_c.append(c)
        s = stops[["stop_id", "stop_name", "stop_lat", "stop_lon"]].dropna(subset=["stop_lat"]).copy()
        s["stop_id"] = name[0] + ":" + s.stop_id
        s["feed"] = name
        all_stops.append(s)
        summary.append(f"{name}: {c.trip.nunique():,} trips, {len(c):,} connections")

    conns = pd.concat(all_c, ignore_index=True)
    stops = pd.concat(all_stops, ignore_index=True).drop_duplicates("stop_id")
    stops = stops[stops.stop_id.isin(set(conns.frm) | set(conns.to))].reset_index(drop=True)
    idx = pd.Series(np.arange(len(stops)), index=stops.stop_id)
    conns = conns[conns.frm.isin(idx.index) & conns.to.isin(idx.index)]
    conns = conns.sort_values(["dep", "arr"]).reset_index(drop=True)
    trip_codes, _ = pd.factorize(conns.trip)

    C.INTERIM.mkdir(parents=True, exist_ok=True)
    stops.insert(0, "stop_idx", np.arange(len(stops)))
    stops.rename(columns={"stop_name": "name", "stop_lat": "lat", "stop_lon": "lon"}).to_csv(
        C.INTERIM / "stops.csv", index=False)
    np.savez_compressed(C.INTERIM / "connections.npz",
                        dep=conns.dep.to_numpy(np.float32), arr=conns.arr.to_numpy(np.float32),
                        frm=idx[conns.frm].to_numpy(np.int32), to=idx[conns.to].to_numpy(np.int32),
                        trip=trip_codes.astype(np.int32))
    summary.append(f"TOTAL: {len(stops):,} stops, {len(conns):,} connections")
    for h in (0, 1, 4, 5, 11, 24):
        n = int(((conns.dep >= h * 60) & (conns.dep < h * 60 + 60)).sum())
        summary.append(f"  departures in hour {h:02d}: {n:,}")
    text = "\n".join(summary)
    (C.INTERIM / "network_summary.txt").write_text(text, encoding="utf-8")
    print(text)


if __name__ == "__main__":
    main()
