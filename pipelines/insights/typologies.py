"""Neighbourhood typologies: unsupervised machine learning (k-means) on each hexagon's transit profile.

Groups hexagons that "behave alike" across the day, so the map can say not just *how bad* a place is but
*what kind of problem* it has (e.g. fine by day but stranded at night, versus simply far from every job).

Features (per hexagon with at least one transit stop within walking distance; from data/out/layer_transit.json):
  night_unreach    share of job sites with no transit within 3 h at 00:30
  early_ratio      05:00 vs 11:00 travel time (pipeline metric, weighted, 4x cap)
  late_ratio       00:30 vs 11:00 travel time (same)
  midday_median    median minutes to the job sites at 11:00
  midday_within60  share of job sites within 60 min at 11:00
  stops_log        log(1 + stops within 1.2 km)
Method: standardise → k-means (k = 3..7, 20 restarts, fixed seed) → keep the k with the best silhouette score.
Clusters are named by fixed rules on their centres (no hand-labelling), and described with the centre values.
Money context (mean fiscal score) is attached where layer_fiscal.json covers the hexagon; it is not a feature,
because fiscal data does not yet cover every ward.

Output: data/out/typologies.json (extra file for the web map; not part of the scoring contract)
Run:    .venv/Scripts/python pipelines/insights/typologies.py
"""
import json
from datetime import date
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.cluster import KMeans
from sklearn.metrics import silhouette_samples, silhouette_score
from sklearn.preprocessing import StandardScaler

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data" / "out"
FEATURES = ["night_unreach", "early_ratio", "late_ratio", "midday_median", "midday_within60", "stops_log"]
FEATURE_LABEL = {
    "night_unreach": "job sites unreachable at 00:30",
    "early_ratio": "05:00 slowdown vs midday",
    "late_ratio": "00:30 slowdown vs midday",
    "midday_median": "typical midday trip",
    "midday_within60": "job sites within an hour at midday",
    "stops_log": "transit stops within walking distance",
}
SEED = 42


def load_features() -> pd.DataFrame:
    transit = json.loads((OUT / "layer_transit.json").read_text(encoding="utf-8"))
    rows = []
    for h3, rec in transit.items():
        m = rec["metrics"]
        sites = m.get("sites", {})
        mid = [s["min_1100"] for s in sites.values() if s.get("min_1100") is not None]
        if not sites or not mid or m.get("stops_within_walk", 1) == 0:
            continue  # no transit stop nearby: nothing to type (shown as "no stop nearby" on the map)
        n = len(sites)
        rows.append({
            "h3_id": h3,
            "night_unreach": sum(s.get("min_0030") is None for s in sites.values()) / n,
            "early_ratio": float(m["early_ratio"]),
            "late_ratio": float(m["late_ratio"]),
            "midday_median": float(np.median(mid)),
            "midday_within60": sum(1 for x in mid if x <= 60) / n,
            "stops_log": float(np.log1p(m.get("stops_within_walk", 0))),
        })
    return pd.DataFrame(rows).set_index("h3_id")


def name_cluster(c: pd.Series) -> tuple[str, str]:
    """Fixed rules on the cluster centre → (name, one-line description)."""
    night = c.night_unreach
    if night < 0.4:
        return ("Connected round the clock",
                f"Most job sites stay reachable after midnight: only {night:.0%} of night trips have no transit.")
    if c.midday_within60 >= 0.5:
        return ("Fine by day, stranded at night",
                f"{c.midday_within60:.0%} of job sites are within an hour at midday, but {night:.0%} can't be reached at 00:30.")
    if c.early_ratio >= 1.4:
        return ("Slow mornings, cut off at night",
                f"05:00 trips take {c.early_ratio:.1f}× as long as at midday, and {night:.0%} of night trips have no transit.")
    return ("Far from jobs, dark at night",
            f"Only {c.midday_within60:.0%} of job sites are within an hour even at midday; {night:.0%} are unreachable at 00:30.")


def main():
    df = load_features()
    X = StandardScaler().fit_transform(df[FEATURES])
    trials = []
    for k in range(3, 8):
        km = KMeans(n_clusters=k, n_init=20, random_state=SEED).fit(X)
        trials.append((silhouette_score(X, km.labels_), k, km))
    best_sil, k, km = max(trials, key=lambda t: t[0])
    df["cluster"] = km.labels_
    typicality = silhouette_samples(X, km.labels_)

    fiscal = {}
    p = OUT / "layer_fiscal.json"
    if p.exists():
        fiscal = {h: r.get("score") for h, r in json.loads(p.read_text(encoding="utf-8")).items()}

    zcent = pd.DataFrame(km.cluster_centers_, columns=FEATURES)
    clusters = []
    order = df.groupby("cluster")["night_unreach"].mean().sort_values().index  # least → most stranded
    remap = {old: new for new, old in enumerate(order)}
    for old in order:
        g = df[df.cluster == old]
        centre = g[FEATURES].mean()
        name, desc = name_cluster(centre)
        z = zcent.loc[old]
        distinct = [FEATURE_LABEL[f] + (" (high)" if z[f] > 0 else " (low)") for f in z.abs().sort_values(ascending=False).index[:3] if abs(z[f]) >= 0.6]
        fs = [fiscal[h] for h in g.index if fiscal.get(h) is not None]
        clusters.append({
            "id": remap[old], "name": name, "description": desc, "hexes": int(len(g)),
            "centre": {
                "night_unreach_pct": round(100 * centre.night_unreach, 1),
                "early_ratio": round(centre.early_ratio, 2),
                "late_ratio": round(centre.late_ratio, 2),
                "midday_median_min": round(centre.midday_median, 1),
                "midday_within60_pct": round(100 * centre.midday_within60, 1),
                "stops_within_walk_median": int(np.median(np.expm1(g.stops_log))),
            },
            "distinguishing": distinct,
            "money": {"mean_fiscal_score": round(float(np.mean(fs)), 1) if fs else None, "hexes_with_fiscal_data": len(fs)},
        })
    out = {
        "model": {
            "method": "k-means on standardised features (scikit-learn), k chosen by silhouette score",
            "features": [FEATURE_LABEL[f] for f in FEATURES],
            "k": int(k), "silhouette": round(float(best_sil), 3),
            "silhouette_by_k": {int(kk): round(float(s), 3) for s, kk, _ in trials},
            "hexes_typed": int(len(df)), "random_state": SEED, "generated": date.today().isoformat(),
            "note": "Hexes with no transit stop within 1.2 km are not typed. Money is context only, not a feature.",
        },
        "clusters": clusters,
        "hexes": {h: {"cluster": remap[int(c)], "typicality": round(float(s), 2)}
                  for (h, c), s in zip(df["cluster"].items(), typicality)},
    }
    (OUT / "typologies.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"k={k} (silhouette {best_sil:.3f}) over {len(df)} hexes")
    for c in clusters:
        print(f"  {c['id']}: {c['name']:<34} {c['hexes']:>4} hexes | {c['description']} | {c['distinguishing']} | money {c['money']}")


if __name__ == "__main__":
    main()
