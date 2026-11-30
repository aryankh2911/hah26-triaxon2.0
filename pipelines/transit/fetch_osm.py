"""Idea 2 (+ station lists for Idea 1): pull transit route relations and job sites from OpenStreetMap.

Outputs
  data/raw/transit/overpass_*.json     cached raw responses
  data/interim/transit/routes.json     one entry per route relation, with ordered stops
  data/interim/transit/coverage.csv    completeness of every route
  data/interim/transit/job_sites.json  job sites resolved to coordinates

Run:  .venv/Scripts/python pipelines/transit/fetch_osm.py [--refresh]
"""
from __future__ import annotations

import csv
import json
import math
import re
import sys
import time

import requests

import config as C

BUS_MODES = {"bus", "trolleybus", "share_taxi"}
RAIL_MODES = {"train", "subway", "light_rail", "monorail"}
# Keep commuter rail / metro, drop long-distance Indian Railways trains passing through.
RAIL_KEEP = re.compile(r"suburban|local|metro|monorail|harbour|trans-?harbour|western|central|line\s*\d|aqua|yellow|red|blue|nerul|uran", re.I)
RAIL_DROP = re.compile(r"express|exp\b|mail|rajdhani|shatabdi|duronto|superfast|passenger|vande|tejas|garib|jan shatabdi|sampark", re.I)

STOP_ROLES = re.compile(r"^(stop|stop_entry_only|stop_exit_only|forward_stop|backward_stop)$")
PLATFORM_ROLES = re.compile(r"^(platform|platform_entry_only|platform_exit_only)$")


def bbox_str(b):
    return f"{b[0]},{b[1]},{b[2]},{b[3]}"


def overpass(query: str, cache_name: str, refresh: bool) -> dict:
    C.RAW.mkdir(parents=True, exist_ok=True)
    path = C.RAW / f"overpass_{cache_name}.json"
    if path.exists() and not refresh:
        return json.loads(path.read_text(encoding="utf-8"))
    for attempt in range(4):
        r = requests.post(C.OVERPASS_URL, data={"data": query},
                          headers={"User-Agent": C.USER_AGENT}, timeout=400)
        if r.status_code == 200:
            path.write_text(r.text, encoding="utf-8")
            return r.json()
        wait = 20 * (attempt + 1)
        print(f"  overpass {r.status_code}, retrying in {wait}s", file=sys.stderr)
        time.sleep(wait)
    r.raise_for_status()


def haversine_m(a, b):
    lat1, lon1, lat2, lon2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    return 2 * 6371000 * math.asin(math.sqrt(h))


def list_route_tags(refresh):
    q_bus = f"""[out:json][timeout:300];
rel["type"="route"]["route"~"^(bus|trolleybus|share_taxi)$"]({bbox_str(C.DEMO_BBOX)});
out tags;"""
    q_rail = f"""[out:json][timeout:300];
rel["type"="route"]["route"~"^(train|subway|light_rail|monorail)$"]({bbox_str(C.REGION_BBOX)});
out tags;"""
    bus = overpass(q_bus, "bus_tags", refresh)["elements"]
    rail = overpass(q_rail, "rail_tags", refresh)["elements"]
    keep_rail = []
    for el in rail:
        t = el.get("tags", {})
        text = " ".join(t.get(k, "") for k in ("name", "network", "operator", "ref", "service"))
        if t.get("route") in {"subway", "light_rail", "monorail"} or t.get("service") == "commuter":
            keep_rail.append(el)
        elif RAIL_KEEP.search(text) and not RAIL_DROP.search(text):
            keep_rail.append(el)
    print(f"bus relations in demo bbox: {len(bus)}; rail/metro relations kept: {len(keep_rail)} of {len(rail)}")
    return bus, keep_rail


def fetch_members(ids, cache_name, refresh):
    ids_s = ",".join(str(i) for i in ids)
    q = f"""[out:json][timeout:400];
rel(id:{ids_s})->.r;
.r out body;
node(r.r);
out body;
way(r.r)["public_transport"="platform"];
out center tags;
way(r.r)["railway"="platform"];
out center tags;"""
    return overpass(q, cache_name, refresh)["elements"]


def ordered_stops(rel, nodes, ways):
    members = rel.get("members", [])

    def resolve(m):
        if m["type"] == "node" and m["ref"] in nodes:
            n = nodes[m["ref"]]
            return m["ref"], n.get("tags", {}), (n["lat"], n["lon"])
        if m["type"] == "way" and m["ref"] in ways:
            w = ways[m["ref"]]
            return m["ref"], w.get("tags", {}), (w["center"]["lat"], w["center"]["lon"])
        return None

    picks = [m for m in members if STOP_ROLES.match(m.get("role", ""))]
    if len(picks) < 2:
        picks = [m for m in members if PLATFORM_ROLES.match(m.get("role", ""))]
    if len(picks) < 2:  # PTv1 tagging: stops are untagged-role nodes with stop tags
        def is_stop(m):
            if m["type"] != "node" or m["ref"] not in nodes:
                return False
            t = nodes[m["ref"]].get("tags", {})
            return (t.get("highway") == "bus_stop" or t.get("railway") in {"station", "halt", "stop"}
                    or t.get("public_transport") in {"stop_position", "platform", "station"})
        picks = [m for m in members if is_stop(m)]

    stops = []
    for m in picks:
        res = resolve(m)
        if not res:
            continue
        osm_id, tags, ll = res
        name = tags.get("name") or tags.get("name:en") or ""
        if stops:
            prev = stops[-1]
            same = haversine_m(prev["ll"], ll) < 60 or (name and name == prev["name"] and haversine_m(prev["ll"], ll) < 300)
            if same:
                continue
        stops.append({"osm_id": f"{m['type'][0]}{osm_id}", "name": name, "ll": ll})
    return stops


def build_routes(rels, kind, refresh):
    if not rels:
        return []
    ids = [r["id"] for r in rels]
    elements = []
    for i in range(0, len(ids), 150):
        elements += fetch_members(ids[i:i + 150], f"{kind}_members_{i // 150}", refresh)
    relmap = {e["id"]: e for e in elements if e["type"] == "relation"}
    nodes = {e["id"]: e for e in elements if e["type"] == "node"}
    ways = {e["id"]: e for e in elements if e["type"] == "way" and "center" in e}
    out = []
    for rid in ids:
        rel = relmap.get(rid)
        if not rel:
            continue
        t = rel.get("tags", {})
        stops = ordered_stops(rel, nodes, ways)
        length_km = sum(haversine_m(a["ll"], b["ll"]) for a, b in zip(stops, stops[1:])) / 1000
        named = sum(1 for s in stops if s["name"])
        problems = []
        if len(stops) < 3:
            problems.append("fewer than 3 stops")
        if not (t.get("ref") or t.get("name")):
            problems.append("no ref/name")
        if length_km < 1:
            problems.append("shorter than 1 km")
        if stops and named / len(stops) < 0.5:
            problems.append("most stops unnamed")
        out.append({
            "relation_id": rid,
            "mode": t.get("route"),
            "ref": t.get("ref", ""),
            "name": t.get("name", ""),
            "from": t.get("from", ""),
            "to": t.get("to", ""),
            "network": t.get("network", ""),
            "operator": t.get("operator", ""),
            "osm_interval": t.get("interval", ""),
            "osm_opening_hours": t.get("opening_hours", ""),
            "n_stops": len(stops),
            "length_km": round(length_km, 2),
            "usable": not problems,
            "problems": "; ".join(problems),
            "stops": [{"osm_id": s["osm_id"], "name": s["name"], "lat": s["ll"][0], "lon": s["ll"][1]} for s in stops],
        })
    return out


def fetch_job_sites(refresh):
    """Resolve job_sites.csv rows to coordinates by matching OSM names inside REGION_BBOX."""
    rows = list(csv.DictReader(open(C.HERE / "job_sites.csv", encoding="utf-8")))
    q = f"""[out:json][timeout:300];
(
  nwr["amenity"="hospital"]({bbox_str(C.REGION_BBOX)});
  nwr["aeroway"="terminal"]({bbox_str(C.REGION_BBOX)});
  nwr["aeroway"="aerodrome"]({bbox_str(C.REGION_BBOX)});
  nwr["landuse"~"industrial|commercial"]["name"]({bbox_str(C.REGION_BBOX)});
  nwr["tourism"="hotel"]["name"]({bbox_str(C.REGION_BBOX)});
  nwr["office"]["name"]({bbox_str(C.REGION_BBOX)});
  nwr["place"]["name"]({bbox_str(C.REGION_BBOX)});
);
out center tags;"""
    els = overpass(q, "job_sites", refresh)["elements"]
    resolved, missing = [], []
    for row in rows:
        pat = re.compile(row["osm_name_regex"], re.I)
        hits = []
        for e in els:
            name = e.get("tags", {}).get("name", "") + " | " + e.get("tags", {}).get("name:en", "")
            if pat.search(name):
                ll = (e["lat"], e["lon"]) if "lat" in e else (e["center"]["lat"], e["center"]["lon"])
                hits.append((e, ll))
        if not hits:
            missing.append(row["name"])
            continue
        # prefer the element type listed first in the CSV hint, else the first hit
        pref = row.get("prefer_tag", "")
        if pref:
            k, _, v = pref.partition("=")
            better = [h for h in hits if h[0].get("tags", {}).get(k) == v]
            hits = better or hits
        e, ll = hits[0]
        resolved.append({"name": row["name"], "category": row["category"], "lat": ll[0], "lon": ll[1],
                         "osm": f"{e['type']}/{e['id']}", "osm_name": e.get("tags", {}).get("name", ""),
                         "workers_hint": row.get("workers_hint", "")})
    return resolved, missing


def main():
    refresh = "--refresh" in sys.argv
    C.INTERIM.mkdir(parents=True, exist_ok=True)
    bus_rels, rail_rels = list_route_tags(refresh)
    routes = build_routes(rail_rels, "rail", refresh) + build_routes(bus_rels, "bus", refresh)
    (C.INTERIM / "routes.json").write_text(json.dumps(routes, ensure_ascii=False, indent=1), encoding="utf-8")

    cols = ["relation_id", "mode", "ref", "name", "network", "operator", "n_stops", "length_km",
            "osm_interval", "osm_opening_hours", "usable", "problems"]
    with open(C.INTERIM / "coverage.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=cols, extrasaction="ignore")
        w.writeheader()
        w.writerows(routes)

    by_mode = {}
    for r in routes:
        m = by_mode.setdefault(r["mode"], [0, 0, set()])
        m[0] += 1
        m[1] += r["usable"]
        if r["usable"] and r["ref"]:
            m[2].add(r["ref"])
    print("\nCoverage (relations, usable, distinct usable refs):")
    for mode, (n, u, refs) in sorted(by_mode.items()):
        print(f"  {mode:10s} {n:4d} {u:4d} {len(refs):4d}")

    sites, missing = fetch_job_sites(refresh)
    (C.INTERIM / "job_sites.json").write_text(json.dumps(sites, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"\nJob sites resolved: {len(sites)}; not found in OSM: {missing or 'none'}")


if __name__ == "__main__":
    main()
