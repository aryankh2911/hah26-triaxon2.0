"""Settings for the dig-once pipeline. Every number below is an assumption with its source; edit freely."""
from datetime import date
from pathlib import Path

try:  # OS certificate store (antivirus / proxy re-signed TLS on Windows)
    import truststore
    truststore.inject_into_ssl()
except ImportError:
    pass

ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent
RAW = ROOT / "data" / "raw" / "digonce"          # git-ignored downloads (OSM, AQI)
OUT = ROOT / "data" / "out"
DETAIL = OUT / "digonce"                          # extra files only the dig-once views read
WARDS_FILE = ROOT / "data" / "ref" / "demo_wards.geojson"
AREAS_FILE = OUT / "areas.geojson"
H3_RES = 8
METRIC_CRS = 32643                                # UTM 43N, metres
SEED = 2026                                       # simulated permits are deterministic

# ---- Calendar -------------------------------------------------------------------------
AS_OF = date(2026, 11, 30)                        # "today" in the demo
SEASON_START = date(2026, 10, 1)                  # BMC trenching season opens after the monsoon
MONSOON_CUTOFF = date(2027, 5, 31)                # BMC: roads must be motorable by 31 May (FPJ 2025)
NEW_DIG_FREEZE = date(2027, 2, 22)                # 2025 precedent: no new excavation after 22 Feb (FPJ)
MONSOON_END = date(2027, 9, 30)
LAST_SEASON_START = date(2025, 10, 1)             # previous season (completed digs, concreting history)

# ---- Rules ----------------------------------------------------------------------------
CLASH_DISTANCE_M = 50                             # README rule; slider in the studio
CLASH_WINDOW_DAYS = 90                            # README rule; slider in the studio
REDIG_MONTHS = 12                                 # BMC one-year no-dig on new concrete roads (FPJ)
SHOP_BUFFER_M = 30                                # shops that face the dug stretch
POI_BUFFER_M = 200                                # schools / hospitals / bus stops "near" a dig
PEOPLE_BUFFER_M = 250
POOR_AQI_PM10 = 100                               # ug/m3, CPCB "moderate" upper bound (24h)
STRIKE_BUFFER_M = 40                              # dig this close to a mapped trunk pipeline = strike risk

# Overrun model: actual duration = planned x X, X ~ lognormal(median, sigma).
# Assumption: BMC finished 56% of planned concretisation by the 2025 cutoff and 531 roads
# were still dug up (FPJ, May 2025) -> overruns are the norm. Median 1.35x, wide spread.
OVERRUN_MEDIAN = 1.35
OVERRUN_SIGMA = 0.40

# ---- Money (INR) ----------------------------------------------------------------------
# Reinstatement per running metre of trench, BMC draft trench policy 2023 (mid-day, 27 May 2023).
REINSTATE_INR_PER_M = {"cc": 32_091, "asphalt": 7_011, "footpath": 7_011}
# Excavation + backfill cost per running metre, ASSUMPTION (not from a BMC source):
# ~35% of the asphalt reinstatement rate. Used only for the "shared trench" upper bound.
EXCAVATION_INR_PER_M = 2_500
MERGED_DURATION_FACTOR = 1.15                     # a shared trench takes 15% longer than the longest single dig

# ---- Agencies. Colours follow the street-paint convention (gas yellow, power red, water blue,
# sewer green) re-stepped for a dark map and checked with the dataviz colour-blind validator in
# depth order; telecom moved from orange to aqua because orange and red could not be told apart.
AGENCIES = {
    "mgl":     {"name": "Mahanagar Gas (MGL)",          "utility": "gas",     "color": "#d28e05", "depth_m": 1.0},
    "aeml":    {"name": "Adani Electricity (AEML)",     "utility": "power",   "color": "#e04f5f", "depth_m": 1.2},
    "telecom": {"name": "Telecom fibre (Jio / Airtel)", "utility": "telecom", "color": "#00a888", "depth_m": 0.6},
    "bmc_hyd": {"name": "BMC Hydraulic Engineer (water)", "utility": "water", "color": "#338ced", "depth_m": 1.5},
    "bmc_swd": {"name": "BMC Sewerage / storm drains",  "utility": "sewer",   "color": "#0aac23", "depth_m": 2.2},
    "mmrda":   {"name": "MMRDA Metro utility diversion", "utility": "metro",  "color": "#9887ef", "depth_m": 2.5},
    "bmc_rd":  {"name": "BMC Roads (concretisation)",   "utility": "road",    "color": "#D6DCDF", "depth_m": 0.45},
}
# Can two utilities share one trench? "full" = same trench, "reinstate" = separate cuts but one
# reinstatement, "none" = must not share (safety clearances). ASSUMPTION based on common
# joint-trench practice: gas kept apart from HV power; sewer too deep to share.
COMPAT = {
    frozenset({"telecom", "power"}): "full",
    frozenset({"telecom", "gas"}): "full",
    frozenset({"telecom", "water"}): "full",
    frozenset({"gas", "water"}): "full",
    frozenset({"gas", "power"}): "reinstate",
    frozenset({"power", "water"}): "reinstate",
    frozenset({"sewer", "water"}): "reinstate",
    frozenset({"sewer", "telecom"}): "reinstate",
    frozenset({"sewer", "gas"}): "reinstate",
    frozenset({"sewer", "power"}): "reinstate",
    frozenset({"metro", "gas"}): "reinstate",
    frozenset({"metro", "power"}): "reinstate",
    frozenset({"metro", "water"}): "reinstate",
    frozenset({"metro", "telecom"}): "reinstate",
    frozenset({"metro", "sewer"}): "reinstate",
}
# Road concretisation should come LAST: any utility dig planned after it is the worst case.

SOURCES = {
    "trench_policy": "https://portal.mcgm.gov.in/irj/go/km/docs/documents/MCGM%20Department%20List/Public%20Relation%20Officer/Press%20Release/Comprehensive%20Trench%20Policy%20Guidelines%20dtd.18.05.2023.pdf",
    "reinstatement_rates": "https://midday-re.vercel.app/mumbai/mumbai-news/article/mumbai-digging-roads-for-utility-could-cost-a-bomb-23288914",
    "may31_cutoff": "https://www.freepressjournal.in/mumbai/mumbai-bmc-halts-new-road-digging-until-ongoing-works-are-completed-sets-may-31-deadline",
    "no_dig_concrete_1yr": "https://www.freepressjournal.in/amp/mumbai/mumbai-news-bmc-disallows-any-digging-of-concrete-roads-for-a-year",
    "roads_still_dug_531": "https://www.freepressjournal.in/amp/mumbai/mumbai-road-works-bmc-completes-56-of-concretisation-project-531-roads-still-dug-up-ahead-of-monsoon",
    "mgl_deemed_approval": "https://www.freepressjournal.in/mumbai/bmc-grants-deemed-approval-for-mgl-pipelines-orders-24-hour-permit-processing-to-fast-track-png-expansion",
    "l_ward_tender_ae138": "https://portal.mcgm.gov.in/irj/go/km/docs/documents/Tenders/ETH/ETH_7000025327_List%20of%20Roads.pdf",
    "osm": "https://www.openstreetmap.org/copyright",
    "open_meteo_aq": "https://open-meteo.com/en/docs/air-quality-api",
}

# Short names people actually use (display only)
ROAD_ALIASES = {
    "Lal Bahadur Shastri Marg": "LBS Marg",
    "Mathuradas Vasanji Road (Andheri Kurla Road)": "Andheri-Kurla Road",
    "Mathuradas Vasanji Road": "Andheri-Kurla Road",
    "Bandra Kurla Complex Road": "BKC Road",
    "Baji Pasalkar Marg (Saki Vihar Road)": "Saki Vihar Road",
    "Santa Cruz – Chembur Link Road": "SCLR",
}

# ---- Problems that usually get missed -------------------------------------------------
# Spare ducts ("dig once" policy): lay empty conduit whenever a trench is open.
SPARE_DUCTS = 2                                   # one for fibre, one for power
DUCT_INR_PER_M = 450                              # ASSUMPTION: 110 mm HDPE duct laid in an already-open trench
FUTURE_SEASONS = 2                                # telecom/power digs expected at the same rate as the last two seasons
# Drain debris before the rain: spoil left near a drain that already floods.
FLOOD_SPOTS_FILE = HERE / "ref" / "flood_spots.json"
DRAIN_BUFFER_M = 150
DRAIN_WATCH = (date(2027, 5, 1), date(2027, 5, 31))
# Board exams: Maharashtra HSC from 8 Feb 2027, SSC from 15 Feb; end dates differ by source (9-18 Mar), widest kept.
EXAM_WINDOW = (date(2027, 2, 8), date(2027, 3, 18))
EXAM_SCHOOL_M = 200
# Contractor track record. SIMULATED: each contractor gets a typical overrun; past digs draw from it.
CONTRACTOR_OVERRUN = {
    "Shree Infra Works": 1.05, "Konkan Civil Pvt Ltd": 1.5, "Sai Utility Services": 1.15, "Vighnaharta Constructions": 1.3,
    "Om Trenchless": 1.1, "Mahalaxmi Engineers": 1.65, "Jai Bhavani Contractors": 1.2, "Coastal Cable Laying Co": 1.4,
}
LATE_GRACE_DAYS = 7

SOURCES.update({
    "exam_dates_2027": "https://www.freepressjournal.in/pune/maharashtra-board-announces-2027-timetable-hsc-exams-from-feb-8-to-march-9-ssc-from-feb-15-to-march-15",
    "flood_spots": "pipelines/digonce/ref/flood_spots.json (news reports, approximate points)",
})

# Wards with permit data (simulated, flagged). Hexes in any other ward of areas.geojson get
# score null + metrics.no_data: true: "no data" must never read as "no hidden cost" (0).
COVERED_WARDS = {"K/E", "H/E", "L"}
