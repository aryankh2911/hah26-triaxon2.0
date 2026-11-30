"""Fiscal layer: can each hex pay for its own roads?

  road upkeep (₹/yr)  = Σ lane-km × upkeep per lane-km by road class
  tax yield  (₹/yr)   = Σ building floor area × Ready Reckoner rate × use multiplier × effective tax rate
  score               = percentile of upkeep ÷ yield across hexes (higher = worse)

Inputs: data/raw/fiscal/*.gpkg (fetch_osm.py), property_rates.csv, config.py
Output: data/out/layer_fiscal.json, data/interim/fiscal/fiscal_by_hex.csv
Run:    .venv/Scripts/python pipelines/fiscal/fiscal_layer.py
"""
import json
import re

import geopandas as gpd
import h3
import numpy as np
import pandas as pd
from shapely.geometry import mapping

import config as C

METRIC_CRS = 32643  # UTM 43N (Mumbai)
RATIO_CAP = 20.0
LOW_COVERAGE = 0.05  # mapped building footprint below 5% of hex area → flag as uncertain


def hex_grid():
    wards = gpd.read_file(C.WARDS_FILE)
    rows = {}
    for _, w in wards.iterrows():
        for c in h3.geo_to_cells(mapping(w.geometry), C.H3_RES):
            rows.setdefault(c, {"h3_id": c, "ward": w["ward"], "area_m2": h3.cell_area(c, "m^2")})
    return pd.DataFrame(rows.values()).set_index("h3_id")


def to_hex(points: gpd.GeoSeries) -> pd.Series:
    p = points.to_crs(4326)
    return pd.Series([h3.latlng_to_cell(y, x, C.H3_RES) for x, y in zip(p.x, p.y)], index=points.index)


def first_number(v, default):
    m = re.search(r"\d+(\.\d+)?", str(v)) if v is not None and v == v else None
    return float(m.group()) if m else default


def roads_by_hex(hexes):
    r = gpd.read_file(C.RAW / "roads.gpkg").to_crs(METRIC_CRS)
    r["cls"] = r.highway.astype(str).str.replace("_link", "", regex=False)
    r.loc[~r.cls.isin(C.DEFAULT_LANES), "cls"] = "road"
    r["lanes_n"] = [min(first_number(l, C.DEFAULT_LANES[c]), 10) for l, c in zip(r.get("lanes"), r.cls)]
    r["lane_km"] = r.geometry.length / 1000 * r.lanes_n
    r["upkeep_lakh"] = r.lane_km * r.cls.map(C.UPKEEP_LAKH_PER_LANE_KM)
    r["h3_id"] = to_hex(r.geometry.interpolate(0.5, normalized=True))
    r = r[r.h3_id.isin(hexes.index)]
    agg = r.groupby("h3_id").agg(lane_km=("lane_km", "sum"), upkeep_lakh=("upkeep_lakh", "sum"))
    top = r.groupby(["h3_id", "cls"]).lane_km.sum().reset_index().sort_values("lane_km").groupby("h3_id").tail(1)
    agg["main_road_class"] = top.set_index("h3_id").cls
    return agg


def levels_from_size(area_m2):
    return next(lv for upper, lv in C.FOOTPRINT_LEVELS if area_m2 <= upper)


def load_buildings():
    """Footprints + type + floors + informal flag, from Open Buildings (preferred) or OSM."""
    osm = gpd.read_file(C.RAW / "buildings.gpkg").to_crs(METRIC_CRS)
    osm["btype"] = osm.building.astype(str).str.lower()
    osm["osm_levels"] = osm["building:levels"] if "building:levels" in osm else None
    ob_file = C.RAW / "open_buildings.gpkg"
    if C.BUILDINGS_SOURCE == "open_buildings" and ob_file.exists():
        b = gpd.read_file(ob_file).to_crs(METRIC_CRS)[["geometry"]]
        b["footprint_m2"] = b.geometry.area
        pts = gpd.GeoDataFrame(geometry=b.geometry.representative_point(), crs=METRIC_CRS)
        hit = gpd.sjoin(pts, osm[["btype", "osm_levels", "geometry"]], predicate="within", how="left")
        hit = hit[~hit.index.duplicated()]
        b["btype"] = hit["btype"].fillna("unknown")
        b["osm_levels"] = hit["osm_levels"]
        b["levels"] = [min(first_number(l, levels_from_size(a) if t in ("unknown", "yes")
                                        else C.DEFAULT_LEVELS.get(t, C.DEFAULT_LEVELS_OTHER)), 60)
                       for l, t, a in zip(b.osm_levels, b.btype, b.footprint_m2)]
        b["informal"] = (b.footprint_m2 < C.SMALL_FOOTPRINT_INFORMAL_M2) & b.btype.isin(["unknown", "yes", "hut"])
        b.attrs["source"] = "Google Open Buildings v3 (+OSM tags where overlapping)"
    else:
        b = osm
        b["footprint_m2"] = b.geometry.area
        b["levels"] = [min(first_number(l, C.DEFAULT_LEVELS.get(t, C.DEFAULT_LEVELS_OTHER)), 60)
                       for l, t in zip(b.osm_levels, b.btype)]
        b["informal"] = False
        b.attrs["source"] = "OpenStreetMap"
    return b


def buildings_by_hex(hexes):
    b = load_buildings()
    source = b.attrs["source"]
    b["use"] = b.btype.map(C.USE_CLASS).fillna("residential")
    b["carpet_m2"] = b.footprint_m2 * b.levels * C.CARPET_TO_GROSS

    inf = gpd.read_file(C.RAW / "informal.gpkg")
    if len(inf):
        hit = gpd.sjoin(b[["geometry"]], inf.to_crs(METRIC_CRS), predicate="intersects").index.unique()
        b.loc[hit, "informal"] = True

    rates = pd.read_csv(C.HERE / "property_rates.csv")
    rg = gpd.GeoDataFrame(rates, geometry=gpd.points_from_xy(rates.lon, rates.lat), crs=4326).to_crs(METRIC_CRS)
    cent = gpd.GeoDataFrame(geometry=b.geometry.centroid, crs=METRIC_CRS)
    near = gpd.sjoin_nearest(cent, rg[["rr_inr_per_sqm", "locality", "geometry"]], how="left").groupby(level=0).first()
    b["rr"] = near.rr_inr_per_sqm
    b["locality"] = near.locality
    mult = b.use.map({"residential": 1.0, "commercial": C.COMMERCIAL_RATE_MULT, "industrial": C.INDUSTRIAL_RATE_MULT})
    b["cv_inr"] = b.carpet_m2 * b.rr * mult
    b["tax_inr"] = b.cv_inr * b.use.map(C.EFFECTIVE_TAX_RATE) * np.where(b.informal, C.INFORMAL_TAXED_SHARE, 1.0)
    b["h3_id"] = to_hex(cent.geometry)
    b = b[b.h3_id.isin(hexes.index)]
    agg = b.groupby("h3_id").agg(n_buildings=("tax_inr", "size"), footprint_m2=("footprint_m2", "sum"),
                                 carpet_m2=("carpet_m2", "sum"), tax_inr=("tax_inr", "sum"),
                                 commercial_m2=("carpet_m2", lambda s: s[b.loc[s.index, "use"] != "residential"].sum()),
                                 informal_m2=("carpet_m2", lambda s: s[b.loc[s.index, "informal"]].sum()),
                                 locality=("locality", lambda s: s.mode().iat[0] if len(s) else ""))
    agg.attrs["source"] = source
    return agg


def main():
    hexes = hex_grid()
    bld = buildings_by_hex(hexes)
    source = bld.attrs["source"]
    df = hexes.join(roads_by_hex(hexes)).join(bld)
    num = ["lane_km", "upkeep_lakh", "n_buildings", "footprint_m2", "carpet_m2", "tax_inr", "commercial_m2", "informal_m2"]
    df[num] = df[num].fillna(0)
    df["ha"] = df.area_m2 / 10_000
    # Calibrate: scale each ward's modelled tax so it sums to BMC's actual collection (if entered).
    df["calibrated"] = False
    for ward, crore in C.WARD_TAX_COLLECTION_CR.items():
        m = df.ward == ward
        if crore and df.loc[m, "tax_inr"].sum() > 0:
            df.loc[m, "tax_inr"] *= crore * 1e7 / df.loc[m, "tax_inr"].sum()
            df.loc[m, "calibrated"] = True
    df["tax_lakh"] = df.tax_inr / 1e5
    df["coverage"] = df.footprint_m2 / df.area_m2
    df["ratio"] = np.where(df.tax_lakh > 0, df.upkeep_lakh / df.tax_lakh.clip(lower=1e-6), RATIO_CAP).clip(max=RATIO_CAP)
    # Fiscal productivity: property tax earned per lane-km of road the area needs.
    df["yield_per_lane_km"] = np.where(df.lane_km > 0, df.tax_lakh / df.lane_km.clip(lower=1e-6), np.nan)
    med = float(np.nanmedian(df.yield_per_lane_km))
    df["rel_to_median"] = df.yield_per_lane_km / med
    df["score"] = ((-df.yield_per_lane_km.fillna(med)).rank(pct=True) * 100).round().astype(int)
    C.INTERIM.mkdir(parents=True, exist_ok=True)
    df.to_csv(C.INTERIM / "fiscal_by_hex.csv")

    out = {}
    for hid, r in df.iterrows():
        reasons = []
        if r.lane_km > 0 and r.calibrated:
            reasons.append(f"Earns ≈ ₹{r.yield_per_lane_km:.0f}L property tax per lane-km of road it needs, "
                           f"{r.rel_to_median:.1f}× the demo-area median")
            reasons.append(f"Roads alone cost ≈ {r.ratio:.0%} of its property tax ({r.lane_km:.0f} lane-km, mostly "
                           f"{r.main_road_class}); water, sewers and drains come on top")
        elif r.lane_km > 0:  # uncalibrated: relative statements only, no absolute ₹
            reasons.append(f"Earns {r.rel_to_median:.1f}× the demo-area median in property tax per lane-km of road it needs")
            reasons.append(f"{r.lane_km:.0f} lane-km of road to maintain, mostly {r.main_road_class}")
        else:
            reasons.append("No mapped roads in this hex")
        informal_share = r.informal_m2 / r.carpet_m2 if r.carpet_m2 else 0
        if r.coverage < LOW_COVERAGE:
            reasons.append(f"Only {r.coverage:.0%} of this area is built up, so the estimate is uncertain")
        elif informal_share >= 0.25:
            reasons.append(f"≈{informal_share:.0%} of floor space is informal housing that pays little or no property tax")
        elif r.carpet_m2 and r.commercial_m2 / r.carpet_m2 < 0.05:
            reasons.append("Almost no commercial floor space to broaden the tax base")
        out[hid] = {
            "score": int(r.score),
            "metrics": {
                "simulated": False, "estimate": True, "tax_calibrated": bool(r.calibrated),
                "lane_km": round(r.lane_km, 2),
                "road_upkeep_inr_per_ha": int(r.upkeep_lakh * 1e5 / r.ha),
                "tax_yield_inr_per_ha": int(r.tax_inr / r.ha),
                "upkeep_to_tax_ratio": round(float(r.ratio), 2),
                "tax_inr_per_lane_km": None if np.isnan(r.yield_per_lane_km) else int(r.yield_per_lane_km * 1e5),
                "tax_per_lane_km_vs_median": None if np.isnan(r.rel_to_median) else round(float(r.rel_to_median), 2),
                "building_floor_area_m2": int(r.carpet_m2),
                "building_coverage": round(float(r.coverage), 3),
                "informal_floor_share": round(float(informal_share), 3),
                "buildings_source": source,
                "nearest_rate_locality": r.locality if isinstance(r.locality, str) else "",
                "rates_status": "placeholder",
                "sources": {"upkeep": C.UPKEEP_SOURCE, "tax": C.TAX_SOURCE},
            },
            "reasons": reasons,
        }
    C.OUT.mkdir(parents=True, exist_ok=True)
    (C.OUT / "layer_fiscal.json").write_text(json.dumps(out, ensure_ascii=False, indent=1, allow_nan=False), encoding="utf-8")

    print(f"buildings source: {source}")
    print(f"{len(df)} hexes | lane-km {df.lane_km.sum():,.0f} | buildings {int(df.n_buildings.sum()):,} | "
          f"informal floor share {df.informal_m2.sum() / df.carpet_m2.sum():.0%}")
    print(f"hexes with <{LOW_COVERAGE:.0%} mapped building coverage: {(df.coverage < LOW_COVERAGE).sum()}")
    print(df.groupby("ward")[["lane_km", "tax_lakh", "yield_per_lane_km", "coverage", "score"]].median().round(2))
    print("corr(score, building coverage):", round(df.score.rank().corr(df.coverage.rank()), 2))


if __name__ == "__main__":
    main()
