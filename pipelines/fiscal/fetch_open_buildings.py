"""Download Google Open Buildings v3 footprints for the demo wards.

Streams the S2 level-4 tile (~0.9 GB gzip) and keeps only buildings inside the wards (+300 m),
so the full tile is never stored. Source: https://sites.research.google/open-buildings/ (CC BY-4.0 / ODbL).

Output: data/raw/fiscal/open_buildings.gpkg (footprint polygons + area_in_meters + confidence)
Run:    .venv/Scripts/python pipelines/fiscal/fetch_open_buildings.py [--refresh]
"""
import gzip
import sys
import time
import urllib.request

import geopandas as gpd
import pandas as pd
import s2sphere
from shapely import wkt

import config as C

BASE = "https://storage.googleapis.com/open-buildings-data/v3/polygons_s2_level_4_gzip/{}_buildings.csv.gz"
MIN_CONFIDENCE = 0.70  # Google suggests 0.65-0.75 for good precision


def tiles_for(bounds):
    w, s, e, n = bounds
    return sorted({s2sphere.CellId.from_lat_lng(s2sphere.LatLng.from_degrees(la, lo)).parent(4).to_token()
                   for la in (s, n) for lo in (w, e)})


def main():
    out = C.RAW / "open_buildings.gpkg"
    if out.exists() and "--refresh" not in sys.argv:
        print("cached:", out)
        return
    area = gpd.read_file(C.WARDS_FILE).to_crs(4326).union_all().buffer(0.003)
    w, s, e, n = area.bounds
    keep, t0 = [], time.time()
    for tok in tiles_for(area.bounds):
        tile = download(BASE.format(tok), C.RAW / f"ob_tile_{tok}.csv.gz")
        with gzip.open(tile) as gz:
            seen = 0
            for chunk in pd.read_csv(gz, chunksize=500_000):
                seen += len(chunk)
                m = chunk.latitude.between(s, n) & chunk.longitude.between(w, e) & (chunk.confidence >= MIN_CONFIDENCE)
                if m.any():
                    keep.append(chunk.loc[m, ["latitude", "longitude", "area_in_meters", "confidence", "geometry"]])
                print(f"  tile {tok}: {seen / 1e6:.1f}M rows read, {sum(map(len, keep)):,} kept ({time.time() - t0:.0f}s)",
                      flush=True)
    df = pd.concat(keep, ignore_index=True)
    g = gpd.GeoDataFrame(df.drop(columns="geometry"), geometry=df.geometry.map(wkt.loads), crs=4326)
    g = g[g.intersects(area)]
    C.RAW.mkdir(parents=True, exist_ok=True)
    g.to_file(out, driver="GPKG")
    print(f"open buildings kept: {len(g):,} -> {out}")
    if "--keep-tile" not in sys.argv:
        for tok in tiles_for(area.bounds):
            (C.RAW / f"ob_tile_{tok}.csv.gz").unlink(missing_ok=True)


def download(url, dest, attempts=20):
    """Resumable download (HTTP Range); survives dropped connections."""
    dest.parent.mkdir(parents=True, exist_ok=True)
    head = urllib.request.urlopen(urllib.request.Request(url, method="HEAD"), timeout=60)
    total = int(head.headers["Content-Length"])
    for i in range(attempts):
        have = dest.stat().st_size if dest.exists() else 0
        if have >= total:
            return dest
        req = urllib.request.Request(url, headers={"User-Agent": C.USER_AGENT, "Range": f"bytes={have}-"})
        try:
            with urllib.request.urlopen(req, timeout=120) as r, open(dest, "ab") as f:
                while True:
                    buf = r.read(1 << 20)
                    if not buf:
                        break
                    f.write(buf)
                    have += len(buf)
                    if have % (100 << 20) < (1 << 20):
                        print(f"  downloaded {have / 1e9:.2f}/{total / 1e9:.2f} GB", flush=True)
        except (OSError, urllib.error.URLError) as e:
            print(f"  connection dropped at {have / 1e9:.2f} GB ({e}); resuming", flush=True)
            time.sleep(min(5 * (i + 1), 30))
    raise RuntimeError(f"download incomplete after {attempts} attempts: {url}")


if __name__ == "__main__":
    main()
