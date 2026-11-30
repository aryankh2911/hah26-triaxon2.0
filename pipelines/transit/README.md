# Transit layer — owner: Vedansh (Person C); pipeline drafted by Claude on `feat/transit`

## Question
Who is stranded with no transit at 5am or after midnight?

## Run it (≈ 2 minutes total)
```bash
cd pipelines/transit
python fetch_feeds.py      # downloads 3 community GTFS feeds into data/raw/transit/feeds/
python build_network.py    # merges them into one day's timetable (+ fills metro headways)
python travel_time.py      # writes data/out/layer_transit.json + data/interim/transit/preview.html
```
`fetch_osm.py` is a backup only (OSM route relations); the GTFS feeds replaced it.

## How it works
1. **Feeds** (`fetch_feeds.py`): suburban rail (real timetable, 3.4k trips), metro, BEST/NMMT/TMT/KDMT buses (81k trips on a weekday).
2. **Network** (`build_network.py`): a Wednesday's services as 2.4M stop-to-stop connections, plus next-morning services before 06:00 shifted +24h so a 00:30 trip sees the first trains.
   Metro L1/L3 come from `frequencies.txt`; **2A, 2B, 7, 9, 7/9 only publish first/last trains, so trips in between use draft headways from `service_bands.csv`**.
3. **Routing** (`travel_time.py`): Connection Scan Algorithm (earliest arrival), walk ≤ 1.2 km to the first stop and from the last stop, transfer walks ≤ 400 m, 1-min boarding slack, 3-hour cap.
   For each of 79 H3 hexes → 20 job sites (`job_sites.csv`) at **05:00, 11:00, 00:30**. If there's no transit within 3 h, the trip needs an auto (Mumbai fare + 25% night surcharge).
4. **Score** (0–100, percentile across hexes; higher = worse):
   0.4 × 5am/11am time ratio + 0.3 × 00:30/11am ratio + 0.3 × share of sites with no transit (5am + 00:30). Unreachable counts as 4×.

## First findings (draft — validate before quoting)
- **5am is mostly fine**: trains start ~04:00, so 5am trips are ~1.2–1.4× slower than midday and every site is reachable.
- **00:30 is the real gap**: 27% of hex→site trips have no transit within 3 h.
- Worst: Andheri East (Marol/SEEPZ hexes): 16 of 20 job sites unreachable at 00:30 (₹100–560 auto instead).
- Best: Kurla, where Central/Harbour trains run until ~01:00.
- Pitch implication: lead with "the night shift", and use 5am as the "longer commute" angle.

## Assumptions to verify (all in `config.py` / CSVs)
- Metro 2A/2B/7/9 headways in `service_bands.csv` (draft).
- Job-site coordinates marked `approx - verify` in `job_sites.csv`.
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
- [ ] Validate 10–15 trips by hand against m-Indicator / Google Maps; put the table here
- [ ] Optional: worker population per hex (Kontur) to turn "hexes" into "workers stranded"
