"""Robustness of the Hidden Cost Score: does a red hex stay red whatever weights you pick?

Draws N random weightings (uniform on the simplex, i.e. Dirichlet(1,1,1)) of the three layers, re-ranks the hexes
each time, and records how often each hex lands in the top 10 and the top quartile. Also reports a version
that ignores layers still marked stub (dig-once until the real layer lands).

Output: adds "robustness" to every record in data/out/hidden_cost_score.json (run after score.py)
Run:    .venv/Scripts/python pipelines/fiscal/robustness.py [--n 2000]
"""
import json
import sys

import numpy as np

import config as C

LAYERS = ["fiscal", "dig", "transit"]


def shares(scores: np.ndarray, weights: np.ndarray, top_k: int):
    totals = scores @ weights.T                         # hexes × draws
    ranks = (-totals).argsort(axis=0).argsort(axis=0)   # 0 = worst
    top_q = int(np.ceil(scores.shape[0] / 4))
    return (ranks < top_k).mean(axis=1), (ranks < top_q).mean(axis=1)


def main():
    n = int(sys.argv[sys.argv.index("--n") + 1]) if "--n" in sys.argv else 2000
    path = C.OUT / "hidden_cost_score.json"
    data = json.loads(path.read_text(encoding="utf-8"))
    ids = sorted(data)
    scores = np.array([[data[i]["breakdown"][k] for k in LAYERS] for i in ids], dtype=float)
    stub = sorted({s for v in data.values() for s in v.get("stub_layers", [])})
    rng = np.random.default_rng(42)

    w_all = rng.dirichlet(np.ones(len(LAYERS)), n)
    top10_all, topq_all = shares(scores, w_all, 10)

    real = [i for i, k in enumerate(LAYERS) if k not in stub]
    w_real = np.zeros((n, len(LAYERS)))
    w_real[:, real] = rng.dirichlet(np.ones(len(real)), n)
    top10_real, topq_real = shares(scores, w_real, 10)

    for j, hid in enumerate(ids):
        data[hid]["robustness"] = {
            "draws": n,
            "top10_share": round(float(top10_all[j]), 3),
            "top_quartile_share": round(float(topq_all[j]), 3),
            "real_layers_only": {"layers": [LAYERS[i] for i in real],
                                 "top10_share": round(float(top10_real[j]), 3),
                                 "top_quartile_share": round(float(topq_real[j]), 3)},
        }
    path.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")

    order = sorted(ids, key=lambda i: -data[i]["total"])[:5]
    print(f"{n} random weightings; stub layers: {stub or 'none'}")
    print("hex              total  top-10 (all)  top-25% (all)  top-25% (real layers only)")
    for hid in order:
        r = data[hid]["robustness"]
        print(f"{hid}  {data[hid]['total']:5d}  {r['top10_share']:12.0%}  {r['top_quartile_share']:13.0%}  "
              f"{r['real_layers_only']['top_quartile_share']:26.0%}")
    always = sum(1 for i in ids if data[i]["robustness"]["real_layers_only"]["top_quartile_share"] >= 0.9)
    print(f"hexes in the top quarter under ≥90% of real-layer weightings: {always}")


if __name__ == "__main__":
    main()
