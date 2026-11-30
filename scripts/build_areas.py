"""Build the shared data/out/areas.geojson with real population per hex (replaces the stub values).

Population comes from the fiscal pipeline's dasymetric estimate (see pipelines/fiscal/config.py):
ward totals (MCGM) and slum shares (Census 2011) spread over informal vs formal residential floor area.
Kontur Population was tried and rejected: it saturates at ~31,000 people per H3 cell in dense Mumbai.

Run after pipelines/fiscal/fiscal_layer.py:
    python scripts/build_areas.py
"""
import sys
from pathlib import Path

import geopandas as gpd
import h3
import pandas as pd
from shapely.geometry import Polygon

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "pipelines" / "fiscal"))
import config as FC  # noqa: E402

BY_HEX = ROOT / "data" / "interim" / "fiscal" / "fiscal_by_hex.csv"
OUT = ROOT / "data" / "out" / "areas.geojson"


def main():
    if not BY_HEX.exists():
        sys.exit("Run pipelines/fiscal/fiscal_layer.py first.")
    df = pd.read_csv(BY_HEX, index_col="h3_id")
    labels = gpd.read_file(FC.WARDS_FILE).set_index("ward").label
    rows = [{"h3_id": hid, "ward": r.ward, "label": labels.get(r.ward, r.ward),
             "population": int(r.population), "population_source": FC.POPULATION_SOURCE,
             "geometry": Polygon([(lng, lat) for lat, lng in h3.cell_to_boundary(hid)])}
            for hid, r in df.iterrows()]
    g = gpd.GeoDataFrame(rows, crs=4326)
    g.to_file(OUT, driver="GeoJSON")
    print(f"{len(g)} hexes, population {g.population.sum():,}")
    print(g.groupby("ward").population.agg(["sum", "median", "min", "max"]))


if __name__ == "__main__":
    main()
