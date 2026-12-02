import { z } from "zod";

export interface SourceError { source: string; message: string }
export type SourceResult<T> = { ok: true; data: T } | { ok: false; error: SourceError };
export interface Location { latitude: number; longitude: number }
export interface MarineHour {
  time: string; waveHeightM: number | null; wavePeriodS: number | null; waveDirectionDeg: number | null;
  swellPrimary: { heightM: number | null; periodS: number | null; directionDeg: number | null };
  swellSecondary: { heightM: number | null; periodS: number | null; directionDeg: number | null };
  windWave: { heightM: number | null; periodS: number | null; directionDeg: number | null };
  swellPeakPeriodS: number | null; seaSurfaceTempC: number | null;
}
export interface MarinePayload { hourly: MarineHour[] }
export interface WeatherHour {
  time: string; windSpeedMs: number | null; windGustMs: number | null; windDirectionDeg: number | null;
  airTempC: number | null; weatherCode: number | null; precipitationMm: number | null;
}
export interface WeatherPayload { hourly: WeatherHour[]; sun: Array<{ date: string; sunrise: string; sunset: string }> }

const n = z.number().finite().nullable();
const a = z.array(n);
const marineInput = z.object({ hourly: z.object({
  time: z.array(z.string()).min(1), wave_height: a, wave_period: a, wave_direction: a,
  swell_wave_height: a, swell_wave_period: a, swell_wave_direction: a,
  secondary_swell_wave_height: a, secondary_swell_wave_period: a, secondary_swell_wave_direction: a,
  wind_wave_height: a, wind_wave_period: a, wind_wave_direction: a,
  swell_wave_peak_period: a, sea_surface_temperature: a,
}) });
const weatherInput = z.object({
  hourly: z.object({ time: z.array(z.string()).min(1), wind_speed_10m: a, wind_direction_10m: a,
    wind_gusts_10m: a, temperature_2m: a, weather_code: a, precipitation: a }),
  daily: z.object({ time: z.array(z.string()), sunrise: z.array(z.string()), sunset: z.array(z.string()) }),
});
const partition = z.object({ heightM: n, periodS: n, directionDeg: n });
const marineOutput = z.object({ hourly: z.array(z.object({ time: z.string().datetime(), waveHeightM: n,
  wavePeriodS: n, waveDirectionDeg: n, swellPrimary: partition, swellSecondary: partition, windWave: partition,
  swellPeakPeriodS: n, seaSurfaceTempC: n })).min(1) });
const weatherOutput = z.object({ hourly: z.array(z.object({ time: z.string().datetime(), windSpeedMs: n,
  windGustMs: n, windDirectionDeg: n, airTempC: n, weatherCode: n, precipitationMm: n })).min(1),
  sun: z.array(z.object({ date: z.string(), sunrise: z.string().datetime(), sunset: z.string().datetime() })) });

function value(raw: unknown): unknown { if (typeof raw !== "string") return raw; try { return JSON.parse(raw) as unknown; } catch { return undefined; } }
function iso(raw: string): string { return new Date(raw.endsWith("Z") ? raw : `${raw}Z`).toISOString(); }
function fail(source: string, message: string | z.ZodError): SourceResult<never> {
  return { ok: false, error: { source, message: typeof message === "string" ? message : z.prettifyError(message) } };
}

export function parseOpenMeteoMarine(raw: unknown): SourceResult<MarinePayload[]> {
  const parsed = z.array(marineInput).min(1).safeParse(value(raw));
  if (!parsed.success) return fail("open-meteo-marine", parsed.error);
  if (parsed.data.some(({ hourly }) => Object.values(hourly).some((items) => items.length !== hourly.time.length))) return fail("open-meteo-marine", "Truncated hourly arrays");
  const data = parsed.data.map(({ hourly: h }) => ({ hourly: h.time.map((time, i) => ({
    time: iso(time), waveHeightM: h.wave_height[i] ?? null, wavePeriodS: h.wave_period[i] ?? null,
    waveDirectionDeg: h.wave_direction[i] ?? null,
    swellPrimary: { heightM: h.swell_wave_height[i] ?? null, periodS: h.swell_wave_period[i] ?? null, directionDeg: h.swell_wave_direction[i] ?? null },
    swellSecondary: { heightM: h.secondary_swell_wave_height[i] ?? null, periodS: h.secondary_swell_wave_period[i] ?? null, directionDeg: h.secondary_swell_wave_direction[i] ?? null },
    windWave: { heightM: h.wind_wave_height[i] ?? null, periodS: h.wind_wave_period[i] ?? null, directionDeg: h.wind_wave_direction[i] ?? null },
    swellPeakPeriodS: h.swell_wave_peak_period[i] ?? null, seaSurfaceTempC: h.sea_surface_temperature[i] ?? null,
  })) }));
  const checked = z.array(marineOutput).safeParse(data);
  return checked.success ? { ok: true, data: checked.data } : fail("open-meteo-marine", checked.error);
}

export function parseOpenMeteoWeather(raw: unknown): SourceResult<WeatherPayload[]> {
  const parsed = z.array(weatherInput).min(1).safeParse(value(raw));
  if (!parsed.success) return fail("open-meteo-weather", parsed.error);
  if (parsed.data.some(({ hourly, daily }) => Object.values(hourly).some((items) => items.length !== hourly.time.length) || Object.values(daily).some((items) => items.length !== daily.time.length))) return fail("open-meteo-weather", "Truncated forecast arrays");
  const data = parsed.data.map(({ hourly: h, daily }) => ({
    hourly: h.time.map((time, i) => ({ time: iso(time), windSpeedMs: h.wind_speed_10m[i] == null ? null : h.wind_speed_10m[i] / 3.6,
      windGustMs: h.wind_gusts_10m[i] == null ? null : h.wind_gusts_10m[i] / 3.6,
      windDirectionDeg: h.wind_direction_10m[i] ?? null, airTempC: h.temperature_2m[i] ?? null,
      weatherCode: h.weather_code[i] ?? null, precipitationMm: h.precipitation[i] ?? null })),
    sun: daily.time.map((date, i) => ({ date, sunrise: iso(daily.sunrise[i]), sunset: iso(daily.sunset[i]) })),
  }));
  const checked = z.array(weatherOutput).safeParse(data);
  return checked.success ? { ok: true, data: checked.data } : fail("open-meteo-weather", checked.error);
}

function url(base: string, locations: Location[], hourly: string): URL {
  const result = new URL(base);
  result.searchParams.set("latitude", locations.map((x) => x.latitude).join(","));
  result.searchParams.set("longitude", locations.map((x) => x.longitude).join(","));
  result.searchParams.set("hourly", hourly); result.searchParams.set("timezone", "GMT");
  result.searchParams.set("forecast_days", "16"); return result;
}
async function json(request: URL, fetchImpl: typeof fetch): Promise<SourceResult<unknown>> {
  try {
    const response = await fetchImpl(request, { signal: AbortSignal.timeout(15_000) });
    return response.ok ? { ok: true, data: await response.json() as unknown } : fail(request.hostname, `HTTP ${response.status}`);
  } catch (error) { return fail(request.hostname, error instanceof Error ? error.message : "Fetch failed"); }
}
export async function fetchOpenMeteoMarine(locations: Location[], fetchImpl: typeof fetch = fetch): Promise<SourceResult<MarinePayload[]>> {
  const request = url("https://marine-api.open-meteo.com/v1/marine", locations, "wave_height,wave_direction,wave_period,swell_wave_height,swell_wave_direction,swell_wave_period,swell_wave_peak_period,secondary_swell_wave_height,secondary_swell_wave_direction,secondary_swell_wave_period,wind_wave_height,wind_wave_direction,wind_wave_period,sea_surface_temperature");
  const result = await json(request, fetchImpl); return result.ok ? parseOpenMeteoMarine(result.data) : result;
}
export async function fetchOpenMeteoWeather(locations: Location[], fetchImpl: typeof fetch = fetch): Promise<SourceResult<WeatherPayload[]>> {
  const request = url("https://api.open-meteo.com/v1/forecast", locations, "wind_speed_10m,wind_direction_10m,wind_gusts_10m,temperature_2m,weather_code,precipitation");
  request.searchParams.set("daily", "sunrise,sunset");
  const result = await json(request, fetchImpl); return result.ok ? parseOpenMeteoWeather(result.data) : result;
}


