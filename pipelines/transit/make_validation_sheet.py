"""Validation sheet: 15 model trips for a person to check by hand (m-Indicator, Google Maps, or asking commuters).

Picks trips with a fixed random seed, spread across wards:
  6 × "no transit within 3 h at 00:30"  (the model's strongest claim, most worth checking)
  5 × reachable at 00:30                 (is the time about right?)
  4 × reachable at 05:00                 (early-shift slowdown)
Only hexagons with a transit stop within walking distance are sampled.

Output: pipelines/transit/validation/night_trip_checks.csv
  Fill in checked_with / checked_result_min / checked_by / notes. "checked_result_min" = door-to-door minutes for
  the same departure time, or "none" if no public transport within 3 hours. The Google Maps link opens transit
  directions between the same two points; set "Depart at" to the listed time before reading it.
Run: .venv/Scripts/python pipelines/transit/make_validation_sheet.py
"""
import csv
import json
import random
from pathlib import Path

import h3

import config as C

SEED = 7
PLAN = [("0030", "none", 6), ("0030", "reachable", 5), ("0500", "reachable", 4)]
TIME_LABEL = {"0030": "00:30", "0500": "05:00", "1100": "11:00"}


def main():
    transit = json.loads((C.OUT / "layer_transit.json").read_text(encoding="utf-8"))
    wards = json.loads(C.WARDS_FILE.read_text(encoding="utf-8"))
    from shapely.geometry import Point, shape
    polys = [(f["properties"]["ward"], f["properties"].get("label", ""), shape(f["geometry"])) for f in wards["features"]]
    sites = {r["name"]: r for r in csv.DictReader(open(C.HERE / "job_sites.csv", encoding="utf-8"))}

    pool = {key: [] for key in PLAN}
    for hid, rec in transit.items():
        m = rec["metrics"]
        if m.get("stops_within_walk", 1) == 0:
            continue
        lat, lon = h3.cell_to_latlng(hid)
        ward = next(((w, lbl) for w, lbl, g in polys if g.contains(Point(lon, lat))), None)
        if not ward:
            continue
        for name, t in m.get("sites", {}).items():
            for (tk, kind, _n) in PLAN:
                v = t.get(f"min_{tk}")
                if (kind == "none") == (v is None) and t.get("min_1100") is not None:
                    pool[(tk, kind, _n)].append((ward, hid, lat, lon, name, v, t.get("min_1100")))

    rng = random.Random(SEED)
    rows, n = [], 0
    for key in PLAN:
        tk, kind, count = key
        cand = pool[key]
        rng.shuffle(cand)
        used_wards, picked = set(), []
        for c in cand:  # spread across wards first, then fill
            if c[0][0] not in used_wards:
                picked.append(c); used_wards.add(c[0][0])
            if len(picked) == count:
                break
        for c in cand:
            if len(picked) == count:
                break
            if c not in picked:
                picked.append(c)
        for (ward, hid, lat, lon, name, v, mid) in picked:
            n += 1
            s = sites[name]
            rows.append({
                "id": n,
                "ward": ward[0],
                "area": ward[1],
                "h3_id": hid,
                "origin_lat": round(lat, 5), "origin_lon": round(lon, 5),
                "job_site": name,
                "dest_lat": s["lat"], "dest_lon": s["lon"],
                "depart": TIME_LABEL[tk],
                "model_result_min": "none" if v is None else round(v),
                "model_midday_min": round(mid),
                "google_maps": (f"https://www.google.com/maps/dir/?api=1&origin={lat:.5f},{lon:.5f}"
                                f"&destination={s['lat']},{s['lon']}&travelmode=transit"),
                "checked_with": "", "checked_result_min": "", "checked_by": "", "notes": "",
            })
    out = C.HERE / "validation" / "night_trip_checks.csv"
    out.parent.mkdir(exist_ok=True)
    with open(out, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        w.writeheader()
        w.writerows(rows)
    print(f"wrote {out} ({len(rows)} trips)")
    for r in rows:
        print(f"  {r['id']:>2} {r['ward']:<4} {r['depart']} → {r['job_site'][:34]:<34} model: {r['model_result_min']}")


if __name__ == "__main__":
    main()
