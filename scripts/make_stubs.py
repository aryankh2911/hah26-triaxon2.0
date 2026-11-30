"""Write FAKE but correctly shaped contract files to data/out/ so the map can be built before any layer is real.

Each layer owner replaces their own file with real output; never edit someone else's file.
Usage: python scripts/make_stubs.py [--only fiscal|digonce|transit|score]
"""
import json
import random
import sys
from pathlib import Path

import geopandas as gpd
import h3
from shapely.geometry import Polygon, mapping

ROOT = Path(__file__).resolve().parents[1]
WARDS = ROOT / "data" / "ref" / "demo_wards.geojson"
OUT = ROOT / "data" / "out"
H3_RES = 8
random.seed(42)


def hex_grid():
    wards = gpd.read_file(WARDS)
    rows = []
    for _, w in wards.iterrows():
        cells = h3.geo_to_cells(mapping(w.geometry), H3_RES)
        for c in cells:
            boundary = [(lng, lat) for lat, lng in h3.cell_to_boundary(c)]
            rows.append({"h3_id": c, "ward": w["ward"], "label": w["label"], "geometry": Polygon(boundary)})
    return gpd.GeoDataFrame(rows, crs=4326).drop_duplicates("h3_id")


def stub_layer(ids, metrics_fn, reasons):
    return {i: {"score": random.randint(5, 95), "metrics": {**metrics_fn(), "simulated": True, "stub": True},
                "reasons": random.sample(reasons, 2)} for i in ids}


def main():
    only = sys.argv[sys.argv.index("--only") + 1] if "--only" in sys.argv else None
    OUT.mkdir(parents=True, exist_ok=True)
    grid = hex_grid()
    ids = list(grid["h3_id"])

    if only in (None, "areas"):
        grid["population"] = [random.randint(2000, 60000) for _ in ids]
        grid.to_file(OUT / "areas.geojson", driver="GeoJSON")

    layers = {
        "fiscal": (lambda: {"tax_yield_inr_per_ha": random.randint(50_000, 2_000_000),
                            "road_upkeep_inr_per_ha": random.randint(100_000, 900_000),
                            "lane_km": round(random.uniform(2, 30), 1)},
                   ["STUB: low property-tax yield per hectare", "STUB: high road upkeep vs revenue",
                    "STUB: dense road network, low-value land"]),
        "digonce": (lambda: {"planned_digs": random.randint(0, 6), "overlapping_clusters": random.randint(0, 3),
                             "mergeable_savings_inr": random.randint(0, 5_000_000), "closure_days_saved": random.randint(0, 60)},
                    ["STUB: 3 digs on the same road within 60 days", "STUB: dig scheduled into monsoon ban",
                     "STUB: road concreted then re-dug"]),
        "transit": (lambda: {"early_ratio": round(random.uniform(1, 3), 2), "late_ratio": round(random.uniform(1, 3), 2),
                             "auto_only_sites_0500": random.randint(0, 8), "median_auto_fare_0500_inr": random.randint(40, 400)},
                    ["STUB: 5am commute to hospital 2.4x longer than at 11am", "STUB: no transit within 1.2 km before 05:30",
                     "STUB: ₹180 auto instead of ₹10 train"]),
    }
    built = {}
    for name, (mfn, reasons) in layers.items():
        built[name] = stub_layer(ids, mfn, reasons)
        if only in (None, name):
            (OUT / f"layer_{name}.json").write_text(json.dumps(built[name], ensure_ascii=False, indent=1), encoding="utf-8")

    if only in (None, "score"):
        score = {}
        for i in ids:
            b = {"fiscal": built["fiscal"][i]["score"], "dig": built["digonce"][i]["score"], "transit": built["transit"][i]["score"]}
            score[i] = {"total": round(sum(b.values()) / 3), "breakdown": b,
                        "reasons": built["fiscal"][i]["reasons"][:1] + built["digonce"][i]["reasons"][:1] + built["transit"][i]["reasons"][:1]}
        (OUT / "hidden_cost_score.json").write_text(json.dumps(score, ensure_ascii=False, indent=1), encoding="utf-8")

    print(f"{len(ids)} hexes across {grid['ward'].nunique()} wards -> {OUT}")


if __name__ == "__main__":
    main()
