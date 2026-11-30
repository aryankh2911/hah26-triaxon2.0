"""Final integration run: check that all three layers cover the same hexagons, then rebuild everything that
combines them (combined score, robustness, Invisible Bill, redevelopment what-if, ward report cards).

Run on `main` after the layer PRs are merged:
    python scripts/integrate.py            # check, then rebuild
    python scripts/integrate.py --check    # check only, change nothing

It stops before rebuilding if any layer is missing hexagons from data/out/areas.geojson, so nothing is
silently dropped or made up.
"""
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "out"
FISCAL = ROOT / "pipelines" / "fiscal"
LAYERS = {"Money (fiscal)": "layer_fiscal.json", "Disruption (dig once)": "layer_digonce.json",
          "People's time (transit)": "layer_transit.json"}
STEPS = ["score.py", "robustness.py", "bill.py", "whatif_redevelop.py", "report_cards.py"]


def check() -> bool:
    areas = json.loads((OUT / "areas.geojson").read_text(encoding="utf-8"))
    grid = {f["properties"]["h3_id"] for f in areas["features"]}
    wards = sorted({f["properties"]["ward"] for f in areas["features"]})
    print(f"grid: {len(grid)} hexagons in {len(wards)} wards ({', '.join(wards)})")
    ok = True
    for name, file in LAYERS.items():
        path = OUT / file
        if not path.exists():
            print(f"  ✗ {name}: {file} missing")
            ok = False
            continue
        data = json.loads(path.read_text(encoding="utf-8"))
        missing, extra = grid - set(data), set(data) - grid
        stub = sum(1 for v in data.values() if (v.get("metrics") or {}).get("stub"))
        sim = sum(1 for v in data.values() if (v.get("metrics") or {}).get("simulated"))
        status = "✓" if not missing else "✗"
        note = f"{len(missing)} missing" if missing else "covers every hexagon"
        if extra:
            note += f", {len(extra)} not in the grid"
        if stub:
            note += f", {stub} still STUB"
        elif sim:
            note += f", {sim} simulated"
        print(f"  {status} {name}: {len(data)} entries, {note}")
        ok &= not missing
    return ok


def main():
    ok = check()
    if "--check" in sys.argv:
        sys.exit(0 if ok else 1)
    if not ok:
        sys.exit("Stopped: a layer doesn't cover every hexagon yet. Rerun that layer on the current grid first.")
    for step in STEPS:
        print(f"→ {step}")
        r = subprocess.run([sys.executable, step], cwd=FISCAL)
        if r.returncode:
            sys.exit(f"Stopped: {step} failed")
    print("Done. Review the diff in data/out/ and reports/ before committing.")


if __name__ == "__main__":
    main()
