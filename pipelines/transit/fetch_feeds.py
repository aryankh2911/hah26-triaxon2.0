"""Idea 3: download the community GTFS feeds into data/raw/transit/feeds/<name>/ (one folder each).

Run: .venv/Scripts/python pipelines/transit/fetch_feeds.py [--refresh]
"""
import sys
import urllib.request
import zipfile

import config as C

FEEDS = {
    "rail": "https://raw.githubusercontent.com/TracksideTransport/Mumbai-Suburban-Rail-GTFS/main/release/mumbai-suburban-rail-gtfs.zip",
    "metro": "https://raw.githubusercontent.com/TracksideTransport/Mumbai-Metro-GTFS/main/release/mumbai-metro-gtfs.zip",
    "bus": "https://github.com/croyla/mumbai-gtfs/raw/refs/heads/main/gtfs_compat.zip",
}


def main():
    refresh = "--refresh" in sys.argv
    for name, url in FEEDS.items():
        d = C.RAW / "feeds" / name
        if (d / "stops.txt").exists() and not refresh:
            print(f"{name}: cached")
            continue
        d.mkdir(parents=True, exist_ok=True)
        z = d.parent / f"{name}.zip"
        req = urllib.request.Request(url, headers={"User-Agent": C.USER_AGENT})
        with urllib.request.urlopen(req, timeout=300) as r, open(z, "wb") as f:
            f.write(r.read())
        with zipfile.ZipFile(z) as zf:
            for m in zf.namelist():  # flatten; refuse paths that escape the folder
                base = m.rsplit("/", 1)[-1]
                if base.endswith(".txt") and ".." not in m:
                    (d / base).write_bytes(zf.read(m))
        print(f"{name}: {sorted(p.name for p in d.iterdir())}")


if __name__ == "__main__":
    main()
