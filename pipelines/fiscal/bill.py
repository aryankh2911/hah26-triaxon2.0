"""The Invisible Bill: one ₹-per-year figure per hex, itemised like a bill.

Line items (each is an annual cost nobody budgets for):
  💰 Fiscal shortfall  What this hex would pay if it earned the area-median property tax per lane-km of road it
                       needs, minus what it actually pays. 0 when it already earns more than the median.
  🚧 Repeat digging    Savings lost by not merging overlapping roadworks (from layer_digonce.json).
  ⏱️ Night commute     What night-shift workers pay out of pocket: an auto fare instead of a ₹10 train where
                       there is no transit at 00:30, plus extra travel time valued at a wage rate.
                       Needs real population in areas.geojson. Until then only the per-worker cost is reported.

Output: data/out/invisible_bill.json
  { "<h3_id>": { "total_inr_per_year": n | null, "per_resident_inr": n | null,
                 "items": [{ "key", "label", "inr_per_year" | null, "basis", "simulated" }],
                 "per_night_worker_inr_per_year": n, "complete": bool } }
Run: .venv/Scripts/python pipelines/fiscal/bill.py
"""
import json
import statistics

import config as C

# ---- assumptions (edit here; each one is shown on the bill as its "basis") ----
# Share of residents commuting to a night shift. No published Indian figure exists (PLFS doesn't record shift
# timing), so this is an ASSUMPTION; the bill also reports the total at 1% and 5% (NIGHT_SHIFT_RANGE).
NIGHT_SHIFT_SHARE = 0.03
NIGHT_SHIFT_RANGE = (0.01, 0.05)
WORK_NIGHTS_PER_YEAR = 300
TRAIN_FARE_INR = 10
# Maharashtra minimum wage, Zone I (Mumbai), unskilled, shops & establishments: ≈₹524/day (Jan 2025) ÷ 8 h.
VALUE_OF_TIME_INR_PER_HOUR = 65


def load(name):
    return json.loads((C.OUT / name).read_text(encoding="utf-8"))


def night_cost_per_worker(sites: dict) -> tuple[float, str]:
    """Average annual extra cost of commuting at 00:30 instead of 11:00, across the 20 job sites."""
    costs, cut_off = [], 0
    for s in sites.values():
        late, mid, fare = s.get("min_0030"), s.get("min_1100"), s.get("auto_fare_0030_inr", 0)
        if late is None:  # no transit: the worker takes an auto
            costs.append(max(fare - TRAIN_FARE_INR, 0))
            cut_off += 1
        elif mid is not None:
            costs.append(max(late - mid, 0) / 60 * VALUE_OF_TIME_INR_PER_HOUR)
    per_trip = statistics.mean(costs) if costs else 0.0
    basis = (f"{cut_off} of {len(sites)} job sites have no transit at 00:30 (auto instead of ₹{TRAIN_FARE_INR} train); "
             f"extra time valued at ₹{VALUE_OF_TIME_INR_PER_HOUR}/h; {WORK_NIGHTS_PER_YEAR} nights/yr")
    return per_trip * WORK_NIGHTS_PER_YEAR, basis


def main():
    fiscal, dig, transit = load("layer_fiscal.json"), load("layer_digonce.json"), load("layer_transit.json")
    areas = json.loads((C.OUT / "areas.geojson").read_text(encoding="utf-8"))
    props = {f["properties"]["h3_id"]: f["properties"] for f in areas["features"]}
    real_pop = all("population_source" in p for p in props.values())

    per_km = [m["tax_inr_per_lane_km"] for m in (v["metrics"] for v in fiscal.values()) if m.get("tax_inr_per_lane_km")]
    median_per_km = statistics.median(per_km)

    out = {}
    for hid in fiscal:
        fm = fiscal[hid]["metrics"]
        # A hex can be missing from another layer while that layer is being extended: report it, don't invent it.
        dm = dig[hid]["metrics"] if hid in dig else None
        tm = transit[hid]["metrics"] if hid in transit else None
        # A layer entry marked no_data (team rule) means "unknown", not zero: treat it like a missing entry.
        dig_reason = tr_reason = None
        if dm is not None and dm.get("no_data"):
            dig_reason = (dig[hid].get("reasons") or ["no roadworks data for this hexagon"])[0]
            dm = None
        if tm is not None and tm.get("no_data"):
            tr_reason = (transit[hid].get("reasons") or ["no transit data for this hexagon"])[0]
            tm = None
        lane_km = fm.get("lane_km") or 0
        actual = (fm.get("tax_inr_per_lane_km") or 0) * lane_km
        shortfall = max(median_per_km * lane_km - actual, 0)
        items = [{
            "key": "fiscal", "label": "💰 Fiscal shortfall", "inr_per_year": round(shortfall),
            "basis": f"earns ₹{actual / 1e5:,.0f}L vs ₹{median_per_km * lane_km / 1e5:,.0f}L at the area-median "
                     f"₹{median_per_km / 1e5:,.0f}L per lane-km ({lane_km:.0f} lane-km)",
            "simulated": False,
        }, {
            "key": "dig", "label": "🚧 Repeat digging",
            "inr_per_year": round(dm.get("mergeable_savings_inr", 0)) if dm is not None else None,
            "basis": (f"{dm.get('overlapping_clusters', 0)} overlapping roadwork clusters could be merged" if dm is not None
                      else f"not yet available: {dig_reason}" if dig_reason
                      else "not yet available: the dig-once layer has no entry for this hexagon"),
            "simulated": bool(dm.get("simulated") or dm.get("stub")) if dm is not None else False,
        }]
        if tm is None:
            per_worker, basis = None, (f"not yet available: {tr_reason}" if tr_reason
                                       else "not yet available: the transit layer has no entry for this hexagon")
        else:
            per_worker, basis = night_cost_per_worker(tm.get("sites", {}))
        pop = props.get(hid, {}).get("population") if real_pop else None
        workers = round(pop * NIGHT_SHIFT_SHARE) if pop else None
        items.append({
            "key": "transit", "label": "⏱️ Night commute",
            "inr_per_year": round(per_worker * workers) if (workers and per_worker is not None) else None,
            "basis": basis if per_worker is None else
                     (f"~{workers:,} night-shift workers × ₹{per_worker:,.0f}/yr each; " if workers
                      else f"₹{per_worker:,.0f}/yr per night-shift worker (needs real population for a total); ") + basis,
            "simulated": False,
        })
        complete = all(i["inr_per_year"] is not None for i in items)
        total = sum(i["inr_per_year"] for i in items) if complete else None
        out[hid] = {
            "total_inr_per_year": total,
            "per_resident_inr": round(total / pop) if (total is not None and pop) else None,
            "items": items,
            "per_night_worker_inr_per_year": round(per_worker) if per_worker is not None else None,
            "night_commute_range_inr_per_year": ([round(per_worker * pop * f) for f in NIGHT_SHIFT_RANGE]
                                                 if (pop and per_worker is not None) else None),
            "complete": complete,
            "simulated_items": [i["key"] for i in items if i["simulated"]],
        }
    (C.OUT / "invisible_bill.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")

    known = [v for v in out.values() if v["total_inr_per_year"] is not None]
    print(f"{len(out)} hexes billed; complete totals: {len(known)} (real population: {real_pop})")
    fs = sorted(out.items(), key=lambda kv: -kv[1]["items"][0]["inr_per_year"])[:3]
    for hid, v in fs:
        pw_ = v['per_night_worker_inr_per_year']
        print(f"  {hid}: fiscal shortfall ₹{v['items'][0]['inr_per_year'] / 1e7:.1f} cr | "
              f"night commute {'n/a' if pw_ is None else f'₹{pw_:,}'}/worker/yr")
    pw = [v["per_night_worker_inr_per_year"] for v in out.values() if v["per_night_worker_inr_per_year"] is not None]
    print(f"night commute per worker: median ₹{statistics.median(pw):,.0f}/yr, max ₹{max(pw):,}/yr")
    if real_pop:
        lo, hi = (sum(v["night_commute_range_inr_per_year"][i] for v in out.values() if v["night_commute_range_inr_per_year"]) / 1e7 for i in (0, 1))
        print(f"night commute total at {NIGHT_SHIFT_RANGE[0]:.0%}-{NIGHT_SHIFT_RANGE[1]:.0%} night-shift share: ₹{lo:,.0f}-{hi:,.0f} cr/yr")
    print(f"total fiscal shortfall across the area: ₹{sum(v['items'][0]['inr_per_year'] for v in out.values()) / 1e7:,.0f} cr/yr")


if __name__ == "__main__":
    main()
