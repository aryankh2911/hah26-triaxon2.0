"""Check data/out/layer_digonce.json against the contract in CLAUDE.md. Exit 1 on any problem."""
import json
import sys

import geopandas as gpd

from config import AREAS_FILE, DETAIL, OUT

errors = []
layer = json.loads((OUT / "layer_digonce.json").read_text(encoding="utf-8"))
areas = set(gpd.read_file(AREAS_FILE)["h3_id"])
if set(layer) != areas:
    errors.append(f"hex ids differ from areas.geojson: {len(set(layer) ^ areas)} mismatched")
for h, v in layer.items():
    if v.get("metrics", {}).get("no_data"):
        if v.get("score") is not None:
            errors.append(f"{h}: a no-data hex must have score null, not {v.get('score')}")
        continue
    if not (isinstance(v.get("score"), int) and 0 <= v["score"] <= 100):
        errors.append(f"{h}: score {v.get('score')} not an int in 0-100")
    if v.get("metrics", {}).get("simulated") is not True:
        errors.append(f"{h}: metrics.simulated must be true (permits are simulated)")
    if not v.get("reasons") or not all(isinstance(r, str) and r for r in v["reasons"]):
        errors.append(f"{h}: reasons must be non-empty strings")
    if "stub" in v.get("metrics", {}):
        errors.append(f"{h}: still a stub")
for f in ["permits.geojson", "clusters.json", "roads.geojson", "context.geojson", "summary.json"]:
    if not (DETAIL / f).exists():
        errors.append(f"missing {DETAIL / f}")
print("\n".join(errors) or f"OK: {len(layer)} hexes, contract satisfied")
sys.exit(1 if errors else 0)
