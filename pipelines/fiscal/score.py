"""Hidden Cost Score: combine the three layer files into one 0-100 score per hex, with reasons.

  total = Σ weight × layer score (each layer is already a 0-100 percentile; re-ranked here so
          every layer has the same spread even if an owner changes their scale)
  reasons = each layer's top reason, ordered by how much that layer contributed

Works with stub or real layer files. Output: data/out/hidden_cost_score.json
Run: .venv/Scripts/python pipelines/fiscal/score.py [--weights fiscal=1,dig=1,transit=1]
"""
import json
import sys

import pandas as pd

import config as C

LAYERS = {"fiscal": "layer_fiscal.json", "dig": "layer_digonce.json", "transit": "layer_transit.json"}
LABEL = {"fiscal": "💰", "dig": "🚧", "transit": "⏱️"}


def parse_weights():
    w = {k: 1.0 for k in LAYERS}
    if "--weights" in sys.argv:
        for part in sys.argv[sys.argv.index("--weights") + 1].split(","):
            k, v = part.split("=")
            w[k.strip()] = float(v)
    total = sum(w.values())
    return {k: v / total for k, v in w.items()}


def main():
    weights = parse_weights()
    data = {k: json.loads((C.OUT / f).read_text(encoding="utf-8")) for k, f in LAYERS.items()}
    # Every hex in any layer is scored. A layer that is missing a hex, or gives score null / no_data, is skipped for
    # that hex (team rule): the weights of the layers that do have a score are rescaled to sum to 1.
    areas_file = C.OUT / "areas.geojson"
    if areas_file.exists():  # the shared grid decides which hexes are scored
        ids = {f["properties"]["h3_id"] for f in json.loads(areas_file.read_text(encoding="utf-8"))["features"]}
    else:
        ids = set.union(*(set(d) for d in data.values()))
    gaps = {k: len(ids - set(d)) for k, d in data.items() if ids - set(d)}
    if gaps:
        print(f"note: layers without an entry for some grid hexes (skipped there, not counted as 0): {gaps}")

    def layer_score(k, i):
        rec = data[k].get(i)
        if not rec or rec.get("score") is None or (rec.get("metrics") or {}).get("no_data"):
            return None
        return rec["score"]
    scores = pd.DataFrame({k: {i: layer_score(k, i) for i in ids} for k in LAYERS}, dtype=float)
    norm = scores.rank(pct=True) * 100  # NaN (no data) stays NaN and is not ranked
    w = pd.Series(weights)
    avail = norm.notna()
    total = (norm.fillna(0) * w).sum(axis=1) / (avail * w).sum(axis=1).replace(0, float("nan"))

    out = {}
    for i in sorted(ids):
        contrib = sorted(((norm.at[i, k] * weights[k], k) for k in LAYERS if pd.notna(norm.at[i, k])), reverse=True)
        reasons = [f"{LABEL[k]} {data[k][i]['reasons'][0]}" for _, k in contrib if data[k].get(i, {}).get("reasons")]
        out[i] = {
            "total": None if pd.isna(total[i]) else int(round(total[i])),
            "breakdown": {k: None if pd.isna(norm.at[i, k]) else int(round(norm.at[i, k])) for k in LAYERS},
            "missing_layers": [k for k in LAYERS if pd.isna(norm.at[i, k])],
            "weights": {k: round(w, 3) for k, w in weights.items()},
            "stub_layers": [k for k in LAYERS if (data[k].get(i, {}).get("metrics") or {}).get("stub")],
            "reasons": reasons,
        }
    (C.OUT / "hidden_cost_score.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    stubs = sorted({s for v in out.values() for s in v["stub_layers"]})
    print(f"{len(out)} hexes scored; weights {weights}; layers still stub: {stubs or 'none'}")
    full = sum(1 for v in out.values() if not v["missing_layers"])
    print(f"hexes with all three layers: {full}; with none: {sum(1 for v in out.values() if v['total'] is None)}")
    top = sorted((kv for kv in out.items() if kv[1]["total"] is not None), key=lambda kv: -kv[1]["total"])[:3]
    for i, v in top:
        print(f"  {i} total {v['total']} {v['breakdown']}")
        for r in v["reasons"]:
            print(f"     {r}")


if __name__ == "__main__":
    main()
