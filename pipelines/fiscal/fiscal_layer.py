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
from shapely.geometry import Polygon, mapping

import config as C

METRIC_CRS = 32643  # UTM 43N (Mumbai)
RATIO_CAP = 20.0
LOW_COVERAGE = 0.05
EMPTY_COVERAGE = 0.02  # with EMPTY_POP: treat as no data (see main)
EMPTY_POP = 1000  # mapped building footprint below 5% of hex area → flag as uncertain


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
    # Cut every road at the hexagon edges and give each hex the length that actually lies inside it.
    # (Assigning a whole segment to the hex holding its midpoint left hexes crossed by long simplified
    # OSM segments with 0 lane-km, so populated hexes were wrongly marked "no data".)
    cells = gpd.GeoDataFrame(
        {"h3_id": list(hexes.index)},
        geometry=[Polygon([(lng, lat) for lat, lng in h3.cell_to_boundary(c)]) for c in hexes.index],
        crs=4326).to_crs(METRIC_CRS)
    r = gpd.overlay(r[["cls", "lanes_n", "geometry"]], cells, how="intersection", keep_geom_type=True)
    r["lane_km"] = r.geometry.length / 1000 * r.lanes_n
    r["upkeep_lakh"] = r.lane_km * r.cls.map(C.UPKEEP_LAKH_PER_LANE_KM)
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

    # Informal housing: OSM-tagged areas + SRA slum clusters (if fetched). Centroid inside → informal.
    polys = [gpd.read_file(p).to_crs(METRIC_CRS)[["geometry"]]
             for p in (C.RAW / "informal.gpkg", C.RAW / "slum_clusters.gpkg") if p.exists()]
    polys = [p for p in polys if len(p)]
    if polys:
        inf = pd.concat(polys, ignore_index=True)
        pts = gpd.GeoDataFrame(geometry=b.geometry.representative_point(), crs=METRIC_CRS)
        hit = gpd.sjoin(pts, inf, predicate="within").index.unique()
        b.loc[hit, "informal"] = True
        b.loc[hit, "use"] = "residential"

    rates = pd.read_csv(C.HERE / "property_rates.csv")
    rg = gpd.GeoDataFrame(rates, geometry=gpd.points_from_xy(rates.lon, rates.lat), crs=4326).to_crs(METRIC_CRS)
    cent = gpd.GeoDataFrame(geometry=b.geometry.centroid, crs=METRIC_CRS)
    # Every building takes the rate of the nearest locality IN ITS OWN WARD, so a rate never crosses a ward line.
    # A building's ward is its hexagon's ward (the rule every other figure uses), so hexes that straddle a ward
    # line stay consistent. Buildings outside the grid get no rate and are dropped below.
    bw = to_hex(cent.geometry).map(hexes.ward)
    near = pd.DataFrame(index=b.index, columns=["rr_inr_per_sqm", "locality"])
    for ward in sorted(set(bw.dropna())):
        mask = bw == ward
        cand = rg[rg.ward == ward][["rr_inr_per_sqm", "locality", "geometry"]]
        if cand.empty:
            raise SystemExit(f"property_rates.csv has no locality for ward {ward}")
        hit = gpd.sjoin_nearest(cent[mask], cand, how="left").groupby(level=0).first()
        near.loc[hit.index, ["rr_inr_per_sqm", "locality"]] = hit[["rr_inr_per_sqm", "locality"]].to_numpy()
    b["rr"] = pd.to_numeric(near.rr_inr_per_sqm)
    b["locality"] = near.locality
    mult = b.use.map({"residential": 1.0, "commercial": C.COMMERCIAL_RATE_MULT, "industrial": C.INDUSTRIAL_RATE_MULT})
    b["cv_inr"] = b.carpet_m2 * b.rr * mult
    exempt = np.where(b.use == "residential", 1 - C.RESIDENTIAL_EXEMPT_TAX_SHARE, 1.0)
    b["tax_inr"] = (b.cv_inr * b.use.map(C.EFFECTIVE_TAX_RATE) * exempt
                    * np.where(b.informal, C.INFORMAL_TAXED_SHARE, 1.0))
    b["h3_id"] = to_hex(cent.geometry)
    b = b[b.h3_id.isin(hexes.index)]
    agg = b.groupby("h3_id").agg(n_buildings=("tax_inr", "size"), footprint_m2=("footprint_m2", "sum"),
                                 carpet_m2=("carpet_m2", "sum"), tax_inr=("tax_inr", "sum"),
                                 commercial_m2=("carpet_m2", lambda s: s[b.loc[s.index, "use"] != "residential"].sum()),
                                 informal_m2=("carpet_m2", lambda s: s[b.loc[s.index, "informal"]].sum()),
                                 locality=("locality", lambda s: s.mode().iat[0] if len(s) else ""))
    agg.attrs["source"] = source
    return agg


def estimate_population(df):
    """Dasymetric: slum population over informal floor area, the rest over formal residential floor area."""
    known = [v for v in C.WARD_SLUM_SHARE.values() if v is not None]
    pop = pd.Series(0.0, index=df.index)
    formal_res = (df.carpet_m2 - df.commercial_m2 - df.informal_m2).clip(lower=0)
    for ward, total in C.WARD_POPULATION.items():
        m = df.ward == ward
        share = C.WARD_SLUM_SHARE.get(ward) or float(np.mean(known))
        for part, weight in ((share, df.informal_m2), (1 - share, formal_res)):
            w = weight[m]
            if w.sum() > 0:
                pop[m] += total * part * w / w.sum()
    return pop.round()


def main():
    hexes = hex_grid()
    bld = buildings_by_hex(hexes)
    source = bld.attrs["source"]
    df = hexes.join(roads_by_hex(hexes)).join(bld)
    num = ["lane_km", "upkeep_lakh", "n_buildings", "footprint_m2", "carpet_m2", "tax_inr", "commercial_m2", "informal_m2"]
    df[num] = df[num].fillna(0)
    df["ha"] = df.area_m2 / 10_000
    df["population"] = estimate_population(df)
    # Calibrate: scale each ward's modelled tax so it sums to BMC's actual collection (if entered).
    # Wards without a figure get the mean scale factor of the wards that have one ("inferred").
    df["calibrated"] = False
    df["calibration"] = "none"
    modelled = df.groupby("ward").tax_inr.sum()
    factors = {w: cr * 1e7 / modelled[w] for w, cr in C.WARD_TAX_COLLECTION_CR.items()
               if cr and modelled.get(w, 0) > 0}
    print("calibration (actual ÷ modelled):", {w: round(f, 2) for w, f in factors.items()})
    for ward in df.ward.unique():
        m = df.ward == ward
        if ward in factors:
            df.loc[m, "tax_inr"] *= factors[ward]
            df.loc[m, ["calibrated", "calibration"]] = [True, "ward collection"]
        elif factors:
            zone = getattr(C, "WARD_ZONE", {}).get(ward)
            shares = getattr(C, "ZONE_UNPUBLISHED_NON_SLUM", {}).get(zone, {})
            if ward in shares and modelled.get(ward, 0) > 0:
                # zone remainder × this ward's share of the zone's unpublished non-slum population
                members = [w for w, z in C.WARD_ZONE.items() if z == zone]
                remainder = C.ZONE_TOTAL_CR[zone] - sum(C.WARD_TAX_COLLECTION_CR.get(w) or 0 for w in members)
                target_cr = remainder * shares[ward] / sum(shares.values())
                df.loc[m, "tax_inr"] *= target_cr * 1e7 / modelled[ward]
                df.loc[m, ["calibrated", "calibration"]] = [True, f"{zone} remainder share (non-slum population)"]
            else:
                same = [f for w, f in factors.items() if zone and C.WARD_ZONE.get(w) == zone]
                df.loc[m, "tax_inr"] *= float(np.mean(same or list(factors.values())))
                df.loc[m, ["calibrated", "calibration"]] = [True, f"inferred from {zone or 'other'} wards"]
    if factors and getattr(C, "ZONE_TOTAL_CR", None):
        ward_cr = df.groupby("ward").tax_inr.sum() / 1e7
        for zone, total in C.ZONE_TOTAL_CR.items():
            members = [w for w, z in C.WARD_ZONE.items() if z == zone]
            published = sum(C.WARD_TAX_COLLECTION_CR.get(w) or 0 for w in members)
            inferred = sum(ward_cr.get(w, 0) for w in members if not C.WARD_TAX_COLLECTION_CR.get(w))
            if inferred:
                print(f"check {zone}: inferred ₹{inferred:,.0f} cr vs zone remainder ₹{total - published:,.0f} cr "
                      f"(shared by every unpublished ward in the zone, not only ours)")
    if factors:
        print("ward tax after calibration, ₹ cr:", (df.groupby("ward").tax_inr.sum() / 1e7).round(0).to_dict())
    df["tax_lakh"] = df.tax_inr / 1e5
    df["coverage"] = df.footprint_m2 / df.area_m2
    df["ratio"] = np.where(df.tax_lakh > 0, df.upkeep_lakh / df.tax_lakh.clip(lower=1e-6), RATIO_CAP).clip(max=RATIO_CAP)
    # Fiscal productivity: property tax earned per lane-km of road the area needs.
    df["yield_per_lane_km"] = np.where(df.lane_km > 0, df.tax_lakh / df.lane_km.clip(lower=1e-6), np.nan)
    med = float(np.nanmedian(df.yield_per_lane_km))
    df["rel_to_median"] = df.yield_per_lane_km / med
    # Per resident (only with real population). Small populations (<500) make the ratio meaningless.
    df["tax_per_resident"] = np.where(df.population >= 500, df.tax_inr / df.population.clip(lower=1), np.nan)
    pr_med = float(np.nanmedian(df.tax_per_resident)) if df.tax_per_resident.notna().any() else np.nan
    # Team rule: a hex with no real data gets score null + metrics.no_data, never a filled-in value.
    # No roads or no buildings means tax per lane-km is undefined here.
    # Also: essentially empty land (under 2% built up and under 1,000 residents: park, creek, mangrove, dumping
    # ground), where a tax-per-road figure would rank uninhabited land as the "worst" place in the city.
    # Only a hex with no public roads has no Money score: tax per lane-km can't be computed with 0 lane-km.
    # Near-empty land and roads without buildings keep their score but are flagged low confidence.
    df["no_data"] = df.lane_km <= 0
    df["thin"] = (df.carpet_m2 <= 0) | ((df.coverage < EMPTY_COVERAGE) & (df.population < EMPTY_POP))
    df["score"] = (-df.yield_per_lane_km.where(~df.no_data)).rank(pct=True) * 100
    C.INTERIM.mkdir(parents=True, exist_ok=True)
    df.to_csv(C.INTERIM / "fiscal_by_hex.csv")

    out = {}
    for hid, r in df.iterrows():
        reasons = []
        if r.no_data:
            # One plain explanation instead of tax figures that would read like findings.
            if r.lane_km <= 0 and r.population >= EMPTY_POP:
                why = ("no public roads in OpenStreetMap, only private or service roads, as on a campus or restricted "
                       "site (e.g. IIT Bombay, BARC). Those roads aren't BMC's to maintain")
            else:
                why = "no public roads here (park, creek, mangrove or open land)"
            reasons.append(f"No Money score: {why}")
        elif r.thin:
            reasons.append("Low confidence: " + ("roads but no buildings to tax here (a highway or open land)" if r.carpet_m2 <= 0
                           else f"nearly empty land ({r.coverage:.0%} built up, about {int(r.population):,} residents)"))
            reasons.append(f"Earns ≈ ₹{r.yield_per_lane_km:.0f}L property tax per lane-km of road it needs, "
                           f"{r.rel_to_median:.1f}× the demo-area median")
        elif r.lane_km > 0 and r.calibrated:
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
        if r.no_data:
            pass
        elif not np.isnan(r.tax_per_resident) and r.calibrated and r.tax_per_resident < 0.5 * pr_med:
            reasons.append(f"≈₹{r.tax_per_resident:,.0f} property tax per resident a year for {int(r.population):,} people, "
                           f"{r.tax_per_resident / pr_med:.1f}× the area median")
        if r.no_data:
            pass
        elif r.coverage < LOW_COVERAGE:
            reasons.append(f"Only {r.coverage:.0%} of this area is built up, so the estimate is uncertain")
        elif informal_share >= 0.25:
            reasons.append(f"≈{informal_share:.0%} of floor space is informal housing that pays little or no property tax")
        elif r.carpet_m2 and r.commercial_m2 / r.carpet_m2 < 0.05:
            reasons.append("Almost no commercial floor space to broaden the tax base")
        out[hid] = {
            "score": None if r.no_data else int(round(r.score)),
            "metrics": {
                "simulated": False, "estimate": True, "tax_calibrated": bool(r.calibrated), "calibration": r.calibration,
                "lane_km": round(r.lane_km, 2),
                "road_upkeep_inr_per_ha": int(r.upkeep_lakh * 1e5 / r.ha),
                "tax_yield_inr_per_ha": int(r.tax_inr / r.ha),
                "upkeep_to_tax_ratio": round(float(r.ratio), 2),
                "tax_inr_per_lane_km": None if np.isnan(r.yield_per_lane_km) else int(r.yield_per_lane_km * 1e5),
                "population": None if np.isnan(r.population) else int(r.population),
                "tax_inr_per_resident": None if np.isnan(r.tax_per_resident) else int(r.tax_per_resident),
                "tax_per_lane_km_vs_median": None if np.isnan(r.rel_to_median) else round(float(r.rel_to_median), 2),
                "building_floor_area_m2": int(r.carpet_m2),
                "building_coverage": round(float(r.coverage), 3),
                # Mostly open land, water or forest: the score is still computed by the usual formula but rests on
                # very little, so the map should show it as "too little data" rather than as a colour.
                "low_data": bool(r.coverage < LOW_COVERAGE or r.lane_km < 1 or r.thin),
                "no_data": bool(r.no_data),
                "no_roads": bool(r.no_data),  # map shows these as "No BMC roads" (park, creek, campus), not plain "No data"
                "informal_floor_share": round(float(informal_share), 3),
                "buildings_source": source,
                "nearest_rate_locality": r.locality if isinstance(r.locality, str) else "",
                "rates_status": "secondary-source ranges, verify on IGR",
                "sources": {"upkeep": C.UPKEEP_SOURCE, "tax": C.TAX_SOURCE, "calibration": C.WARD_TAX_SOURCE},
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
