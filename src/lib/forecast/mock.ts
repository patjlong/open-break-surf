/**
 * Fixture-backed mock bundle. Permanent test/dev helper (Claude-owned):
 * UI packages develop against realistic data before live ingestion lands,
 * and tests use it forever. Data comes from recorded REAL API responses.
 */
import marineFixture from "../../../tests/fixtures/open-meteo-marine.json";
import weatherFixture from "../../../tests/fixtures/open-meteo-weather.json";
import tideFixture from "../../../tests/fixtures/coops-8638863-predictions.json";
import tideCurveFixture from "../../../tests/fixtures/coops-8638863-predictions-curve.json";
import { SPOTS } from "@/config/spots";
import type {
  HourlyForecast,
  SpotForecastBundle,
  TideEvent,
  TidePoint,
} from "@/types/forecast";

type MarineLocation = (typeof marineFixture)[number];
type WeatherLocation = (typeof weatherFixture)[number];

function num(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function buildHourly(marine: MarineLocation, weather: WeatherLocation): HourlyForecast[] {
  const m = marine.hourly;
  const w = weather.hourly;
  return m.time.map((time: string, i: number) => ({
    time: `${time}:00Z`.replace(/:00:00Z$/, ":00Z"),
    waveHeightM: num(m.wave_height[i]),
    wavePeriodS: num(m.wave_period[i]),
    waveDirectionDeg: num(m.wave_direction[i]),
    swellPrimary: {
      heightM: num(m.swell_wave_height[i]),
      periodS: num(m.swell_wave_period[i]),
      directionDeg: num(m.swell_wave_direction[i]),
    },
    swellSecondary: {
      heightM: num(m.secondary_swell_wave_height[i]),
      periodS: num(m.secondary_swell_wave_period[i]),
      directionDeg: num(m.secondary_swell_wave_direction[i]),
    },
    windWave: {
      heightM: num(m.wind_wave_height[i]),
      periodS: num(m.wind_wave_period[i]),
      directionDeg: num(m.wind_wave_direction[i]),
    },
    swellPeakPeriodS: num(m.swell_wave_peak_period[i]),
    seaSurfaceTempC: num(m.sea_surface_temperature[i]),
    windSpeedMs: num(w.wind_speed_10m[i]) !== null ? (w.wind_speed_10m[i] as number) / 3.6 : null, // km/h -> m/s
    windGustMs: num(w.wind_gusts_10m[i]) !== null ? (w.wind_gusts_10m[i] as number) / 3.6 : null,
    windDirectionDeg: num(w.wind_direction_10m[i]),
    airTempC: num(w.temperature_2m[i]),
    weatherCode: num(w.weather_code[i]),
    precipitationMm: num(w.precipitation[i]),
  }));
}

/** Deterministic realistic bundle for a spot, built from recorded fixtures. */
export function mockBundle(spotSlug: string): SpotForecastBundle {
  const idx = Math.max(
    0,
    SPOTS.findIndex((s) => s.slug === spotSlug),
  );
  const marine = marineFixture[idx] ?? marineFixture[0];
  const weather = weatherFixture[idx] ?? weatherFixture[0];
  const fetchedAt = "2026-07-12T05:00:00Z";

  const events: TideEvent[] = tideFixture.predictions.map((p) => ({
    time: `${p.t.replace(" ", "T")}:00Z`,
    heightFt: Number(p.v),
    type: p.type as "H" | "L",
  }));
  const curve: TidePoint[] = tideCurveFixture.predictions.map((p) => ({
    time: `${p.t.replace(" ", "T")}:00Z`,
    heightFt: Number(p.v),
  }));

  const sun = (weather.daily?.time ?? []).map((date: string, i: number) => ({
    date,
    sunrise: `${weather.daily.sunrise[i]}:00Z`,
    sunset: `${weather.daily.sunset[i]}:00Z`,
  }));

  return {
    spotSlug,
    generatedAt: fetchedAt,
    hourly: buildHourly(marine, weather),
    tides: { station: "8638863", events, curve },
    buoyObs: null,
    hazards: [],
    surfZone: null,
    sun,
    waterTempC: num(marine.hourly.sea_surface_temperature[0]),
    provenance: [
      { variable: "swell", source: "open-meteo-marine", agency: "Open-Meteo marine model", fetchedAt, staleness: "fresh" },
      { variable: "wind", source: "open-meteo-weather", agency: "Open-Meteo (GFS/ICON blend)", fetchedAt, staleness: "fresh" },
      { variable: "tides", source: "coops-predictions", agency: "NOAA CO-OPS station 8638863", station: "8638863", fetchedAt, staleness: "fresh" },
    ],
    degraded: [],
  };
}
