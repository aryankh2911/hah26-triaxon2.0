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
    ids = set.intersection(*(set(d) for d in data.values()))
    missing = {k: len(set(d) - ids) for k, d in data.items() if set(d) - ids}
    if missing:
        print(f"warning: hexes missing from some layers were dropped: {missing}")

    scores = pd.DataFrame({k: {i: data[k][i]["score"] for i in ids} for k in LAYERS})
    norm = scores.rank(pct=True) * 100
    total = sum(norm[k] * w for k, w in weights.items())

    out = {}
    for i in sorted(ids):
        contrib = sorted(((norm.at[i, k] * weights[k], k) for k in LAYERS), reverse=True)
        reasons = [f"{LABEL[k]} {data[k][i]['reasons'][0]}" for _, k in contrib if data[k][i].get("reasons")]
        out[i] = {
            "total": int(round(total[i])),
            "breakdown": {k: int(round(norm.at[i, k])) for k in LAYERS},
            "weights": {k: round(w, 3) for k, w in weights.items()},
            "stub_layers": [k for k in LAYERS if data[k][i]["metrics"].get("stub")],
            "reasons": reasons,
        }
    (C.OUT / "hidden_cost_score.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    stubs = sorted({s for v in out.values() for s in v["stub_layers"]})
    print(f"{len(out)} hexes scored; weights {weights}; layers still stub: {stubs or 'none'}")
    top = sorted(out.items(), key=lambda kv: -kv[1]["total"])[:3]
    for i, v in top:
        print(f"  {i} total {v['total']} {v['breakdown']}")
        for r in v["reasons"]:
            print(f"     {r}")


if __name__ == "__main__":
    main()
