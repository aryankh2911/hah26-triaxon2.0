# Transit layer — owner: Vedansh (Person C); pipeline drafted by Claude on `feat/transit`

## Question
Who is stranded with no transit at 5am or after midnight?

## Output
`data/out/layer_transit.json` (contract in `CLAUDE.md`).

## Data sources (community, unofficial — credit on slides)
- Suburban rail GTFS: github.com/TracksideTransport/Mumbai-Suburban-Rail-GTFS (ODbL / CC BY-SA)
- Metro GTFS: github.com/TracksideTransport/Mumbai-Metro-GTFS (headways only for Lines 1 & 3)
- BEST/NMMT bus GTFS: github.com/croyla/mumbai-gtfs (Mobility Database mdb-3138, MIT-0)
- OSM via Overpass: backup route geometry + job-site locations (`fetch_osm.py`)

## Tasks
- [ ] Merge the three feeds; fill Metro 2A/2B/7/9 headways from `service_bands.csv` (draft numbers — verify)
- [ ] Travel time per hex → each job site in `job_sites.csv` at 05:00, 11:00, 00:30 (auto fare fallback)
- [ ] Score + reasons → `layer_transit.json`
- [ ] Validate 10–15 trips by hand against m-Indicator / Google Maps; put the table in this README
- [ ] Add coordinates by hand for job sites OSM didn't find: KEM Hospital, Seven Hills Hospital, ITC Maratha

Note: GTFS times after midnight appear as `24:xx` / `25:xx`.
