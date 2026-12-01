# Transit layer — owner: Vedansh (Person C); pipeline drafted by Claude on `feat/transit`

## Question
Who is stranded with no transit at 5am or after midnight?

## Run it (≈ 2 minutes total)
```bash
cd pipelines/transit
python fetch_feeds.py      # downloads 3 community GTFS feeds into data/raw/transit/feeds/
python build_network.py    # merges them into one day's timetable (+ fills metro headways)
python travel_time.py      # writes data/out/layer_transit.json + data/interim/transit/preview.html
python export_network_map.py   # writes data/out/transit_network.geojson (lines, stations, bus segments for the map)
```
`transit_network.geojson` is an extra map file, not part of the scoring contract: rail and metro lines from the feeds'
`shapes.txt` in their official colours, every rail/metro station, and bus stop-to-stop segments around the study wards.
Stations and bus segments carry `dep_0500`, `dep_1100`, `dep_0030`: departures per hour in 04:30–05:30, 10:30–11:30
and 00:00–01:00 (both directions). Near the study wards at 00:30, 92 of 203 stations and 43% of bus segments have any service.
`fetch_osm.py` is a backup only (OSM route relations); the GTFS feeds replaced it.

## How it works
1. **Feeds** (`fetch_feeds.py`): suburban rail (real timetable, 3.4k trips), metro, BEST/NMMT/TMT/KDMT buses (81k trips on a weekday).
2. **Network** (`build_network.py`): a Wednesday's services as 2.4M stop-to-stop connections, plus next-morning services before 06:00 shifted +24h so a 00:30 trip sees the first trains.
   Metro L1/L3 come from `frequencies.txt`; **2A, 2B, 7, 9, 7/9 only publish first/last trains, so trips in between use draft headways from `service_bands.csv`**.
3. **Routing** (`travel_time.py`): Connection Scan Algorithm (earliest arrival), walk ≤ 1.2 km to the first stop and from the last stop, transfer walks ≤ 400 m, 1-min boarding slack, 3-hour cap.
   For each of 401 H3 hexes (9 wards) → 29 job sites (`job_sites.csv`) at **05:00, 11:00, 00:30**. If there's no transit within 3 h, the trip needs an auto (Mumbai fare + 25% night surcharge).
   `metrics.stops_within_walk` counts timetable stops within 1.2 km of the hex centre; **0 means no transit at any hour**
   (87 hexes: mostly Sanjay Gandhi National Park in T and R/C, plus mangroves/creeks in M/E and S, forest by Film City,
   and the Madh/Marve/Erangal villages in P/N, where BEST does run buses, so the community bus feed is probably missing
   stops there). Treat these as "check", not as findings.
4. **Score** (0–100, percentile across hexes; higher = worse):
   0.4 × 5am/11am time ratio + 0.3 × 00:30/11am ratio + 0.3 × share of sites with no transit (5am + 00:30). Unreachable counts as 4×.

## Findings (draft — validate before quoting)
Wards: K/E, H/E, L (original) + M/E (Govandi/Mankhurd), S (Bhandup/Kanjurmarg), P/N (Malad/Malvani), and a second
round T (Mulund), R/S (Kandivali/Charkop), R/C (Borivali). Chosen after screening all 24 wards (night trips to job
sites within 10 km with no transit at 00:30: T 67%, P/N 64%, R/S 58%, S 49%, M/E 47%, R/C 31% vs K/E 22%, H/E 16%,
L 10%). Figures below exclude the 87 hexes with no stop within walking distance.
- **5am is mostly fine**: trains start ~04:00; only 2 trips (far Borivali/Aarey → Vashi APMC) can't be made within 3 h, but trips are slower than midday.
- **00:30 is the real gap**: 63% of hex→site trips (5,775 of 9,106) have no transit within 3 h.
- By ward at 00:30: R/C 86%, T 84%, R/S 82%, P/N 82%, M/E 68%, S 63%, K/E 32%, L 18%, H/E 15%.
- Worst: 41 hexes (in Borivali, Mulund, Govandi/Mankhurd and others) where none of the 29 job sites can be reached after midnight.
- Original 3 wards with the original 20 sites are unchanged (27% unreachable; Andheri East 16 of 20). Adding sites
  and wards changes the **percentile scores** of the original hexes (they now rank better against the new wards).
- Pitch implication: lead with "the night shift", and use 5am as the "longer commute" angle.

## Hand check against Google Maps (15 trips, 1 Dec 2026)
`validation/night_trip_checks.csv`: 15 model trips across all 9 wards, checked in Google Maps transit with "Depart at"
set (Thu 3 Dec 00:30 for night trips, Wed 2 Dec 05:00 for early ones).
- **11 of 15 agree on whether the trip is possible at all** (4 of the 6 "no transit at 00:30" claims confirmed).
- **4 disagree, two each way:** the model missed night buses A-391 + 307 from Mulund (trip 3) and a 00:51 train from
  Bandra (trip 6, where the Sion Hospital coordinates are also approximate); it was too optimistic for Govandi → airport
  (trip 9) and Chakala → airport (trip 11, Google offers only a 52-min walk).
- **Where both say "possible" (7 trips), the model is faster than Google in 6**, by 6–53 min (median 16), most likely
  because it under-counts waiting and walking.
- Takeaway: the night-shift gap is real but the headline share is approximate; Google's night-bus data can be
  incomplete too, so neither source is treated as ground truth.

## Assumptions to verify (all in `config.py` / CSVs)
- Metro 2A/2B/7/9 headways in `service_bands.csv` (draft).
- Job-site coordinates marked `approx - verify` in `job_sites.csv`. The 9 sites added for the new wards (NESCO, Film City,
  Infinity IT Park, Shatabdi Kandivali/Govandi, Bhagwati Borivali, Kokilaben, Rajawadi, Vashi APMC) are OSM coordinates.
- Malad (P/N) shows unusually high night bus departures in the community feed (night/midday 0.84 vs ~0.3 elsewhere): check.
- Auto fare ₹26 min + ₹17.14/km (Feb 2025 revision), +25% midnight–5am; road circuity 1.35; 22 km/h.
- Bus feed intermediate stop times are interpolated by its publisher.

## Data sources (community, unofficial — credit on slides)
- Suburban rail GTFS: github.com/TracksideTransport/Mumbai-Suburban-Rail-GTFS (ODbL / CC BY-SA)
- Metro GTFS: github.com/TracksideTransport/Mumbai-Metro-GTFS
- BEST/NMMT bus GTFS: github.com/croyla/mumbai-gtfs (Mobility Database mdb-3138, MIT-0)
- Ward polygons: Datameet (CC BY-SA 2.5 IN); OSM © OpenStreetMap contributors (ODbL)

## Tasks
- [x] Merge the three feeds; fill Metro 2A/2B/7/9 headways (draft numbers)
- [x] Travel time per hex → job sites at 05:00, 11:00, 00:30 with auto fallback
- [x] Score + reasons → `layer_transit.json`
- [ ] Verify metro headways and `approx` job-site coordinates
- [x] Validate 15 trips by hand against Google Maps (results above; m-Indicator check still welcome)
- [ ] Optional: worker population per hex (Kontur) to turn "hexes" into "workers stranded"
- [ ] Check the 87 `stops_within_walk == 0` hexes (national-park ones are expected) against BEST routes (Madh/Marve/Erangal)
