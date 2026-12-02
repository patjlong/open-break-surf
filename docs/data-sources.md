# Data sources

The single reference for every upstream source. This doc feeds the public /sources page ("Our Sources" - the brand promise), the provenance drawer, and every ingest work package. Verified live 2026-07-12; fixtures recorded in `tests/fixtures/`.

## Sources

| Source id | Agency | Endpoint | Cadence | Cache TTL | License/attribution |
|---|---|---|---|---|---|
| `open-meteo-marine` | Open-Meteo (marine model blend) | `https://marine-api.open-meteo.com/v1/marine` - batched all 4 spots in ONE call (comma-separated lat/lon), `forecast_days=16`, hourly: wave + swell/secondary-swell/wind-wave partitions (height/direction/period), `swell_wave_peak_period`, `sea_surface_temperature` | hourly | 2 h | CC BY 4.0; attribute "Weather data by Open-Meteo.com". Free tier is non-commercial: buy API plan before enabling Pro |
| `open-meteo-weather` | Open-Meteo (GFS/ICON blend) | `https://api.open-meteo.com/v1/forecast` - same batching, hourly: `wind_speed_10m,wind_direction_10m,wind_gusts_10m,temperature_2m,weather_code,precipitation`, daily: `sunrise,sunset` | hourly | 2 h | same as above |
| `ndbc` | NOAA NDBC buoy 44014 (64 nm E of VB) | `https://www.ndbc.noaa.gov/data/realtime2/44014.txt` (std met) + `44014.spec` (spectral summary). Fixed-width text, `MM` = missing, first two lines are headers, newest row first | 30 min | 1.5 h | US public domain. Observed ground truth shown beside model data |
| `coops-predictions` | NOAA CO-OPS station 8638863 (Chesapeake Bay Bridge Tunnel) | `.../datagetter?product=predictions&station=8638863&datum=MLLW&units=english&time_zone=gmt&format=json` - `interval=hilo&range=336` for events, no interval + `range=48` for the 6-min curve. NOTE: `begin_date=YYYYMMDD` required with `range` | daily | 26 h | US public domain |
| `coops-obs` | NOAA CO-OPS station 8638610 (Sewells Point) | same API, `product=water_temperature` and `product=water_level`, `date=latest`. NOTE: 8638863 has NO sensors (predictions-only subordinate station) - obs come from 8638610 | 30 min | 1.5 h | US public domain |
| `nws-alerts` | NWS (Wakefield AKQ) | `https://api.weather.gov/alerts/active?zone=VAZ098` (Virginia Beach land zone) + `zone=ANZ656` (coastal waters). GeoJSON | 15 min | 45 min | US public domain. REQUIRED header: `User-Agent: openbreaksurf.example (contact@example.com)` |
| `nws-srf` | NWS Surfzone Forecast (AKQ) | `https://api.weather.gov/products/types/SRF/locations/AKQ` then GET the latest product `@id`. Product text contains per-beach rip current risk (LOW/MODERATE/HIGH) | hourly | 3 h | US public domain, same UA rule |

## Hard rules

1. Nothing in a user request path ever calls these endpoints. Only `/api/ingest/tick` (service role, CRON_SECRET-protected) fetches upstream; users and /tv read `forecast_cache`.
2. One live row per `(spot_id, source)` in `forecast_cache`, upsert-in-place. On failure keep last payload, set `status='error'`, log to `ingest_runs`.
3. Every parser handles missing data (`MM` in NDBC, absent keys elsewhere) and zod-validates its normalized payload.
4. Budgets at 15-min tick cadence: Open-Meteo ~48 calls/day (batched), NDBC ~96, CO-OPS ~100, NWS ~120. All far inside free limits; never increase cadence without checking this table.
5. Staleness thresholds (drive UI badges + Scope confidence): fresh < 1x cadence, aging < 2x, stale >= 2x.

## Fixture inventory (recorded 2026-07-12, real responses)

open-meteo-marine.json (4 locations, all partition vars, meters), open-meteo-weather.json, ndbc-44014-txt.txt (~45 days, includes MM gaps), ndbc-44014-spec.txt, coops-8638863-predictions.json (54 hi/lo events), coops-8638863-predictions-curve.json (6-min), coops-8638610-water-temp.json (82.8 F reading), coops-8638610-water-level.json, nws-alerts-vaz098.json (empty features - calm day), nws-alerts-anz656.json (active marine alert - real hazard sample; the public NWS webmaster sender address was replaced with alerts@example.com in this portfolio copy), nws-srf-akq-list.json, nws-srf-akq-latest.json (full SRF product text with rip risk lines).
