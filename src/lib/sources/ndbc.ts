import { z } from "zod";
import type { BuoyObs } from "@/types/forecast";
import type { SourceResult } from "./open-meteo";

const n = z.number().finite().nullable();
const schema = z.object({ station: z.string(), time: z.string().datetime(), waveHeightM: n, dominantPeriodS: n,
  averagePeriodS: n, meanWaveDirectionDeg: n, swellHeightM: n, swellPeriodS: n, swellDirection: z.string().nullable(),
  windWaveHeightM: n, windWavePeriodS: n, steepness: z.string().nullable(), waterTempC: n });
function num(value: string | undefined): number | null {
  if (!value || value === "MM") return null; const parsed = Number(value); return Number.isFinite(parsed) ? parsed : null;
}
function rows(text: string, min: number): string[][] | null {
  if (!text.includes("#YY") || !text.includes("#yr")) return null;
  const data = text.split(/\r?\n/).filter((line) => line.trim() && !line.startsWith("#")).map((line) => line.trim().split(/\s+/));
  return data.length && data.every((row) => row.length >= min) ? data : null;
}
function time(row: string[]): string | null {
  const parts = row.slice(0, 5).map(Number); if (parts.some((part) => !Number.isInteger(part))) return null;
  const [year, month, day, hour, minute] = parts; const date = new Date(Date.UTC(year, month - 1, day, hour, minute));
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}
export function parseNdbc(stdText: unknown, specText: unknown, station = "44014"): SourceResult<BuoyObs> {
  if (typeof stdText !== "string" || typeof specText !== "string") return { ok: false, error: { source: "ndbc", message: "NDBC inputs must be text" } };
  const stdRows = rows(stdText, 15); const specRows = rows(specText, 15);
  if (!stdRows || !specRows) return { ok: false, error: { source: "ndbc", message: "Invalid or truncated NDBC response" } };
  const std = stdRows[0]; const observedAt = time(std);
  if (!observedAt) return { ok: false, error: { source: "ndbc", message: "Invalid NDBC timestamp" } };
  const spec = specRows.find((row) => time(row) === observedAt) ?? specRows[0];
  const data: BuoyObs = { station, time: observedAt, waveHeightM: num(std[8]), dominantPeriodS: num(std[9]),
    averagePeriodS: num(std[10]), meanWaveDirectionDeg: num(std[11]), swellHeightM: num(spec[6]),
    swellPeriodS: num(spec[7]), swellDirection: spec[10] === "MM" ? null : spec[10],
    windWaveHeightM: num(spec[8]), windWavePeriodS: num(spec[9]), steepness: spec[12] === "MM" ? null : spec[12],
    waterTempC: num(std[14]) };
  const checked = schema.safeParse(data);
  return checked.success ? { ok: true, data: checked.data } : { ok: false, error: { source: "ndbc", message: z.prettifyError(checked.error) } };
}
export async function fetchNdbc(station = "44014", fetchImpl: typeof fetch = fetch): Promise<SourceResult<BuoyObs>> {
  try {
    const base = `https://www.ndbc.noaa.gov/data/realtime2/${station}`;
    const [std, spec] = await Promise.all([fetchImpl(`${base}.txt`, { signal: AbortSignal.timeout(15_000) }), fetchImpl(`${base}.spec`, { signal: AbortSignal.timeout(15_000) })]);
    if (!std.ok || !spec.ok) return { ok: false, error: { source: "ndbc", message: `HTTP ${std.status}/${spec.status}` } };
    return parseNdbc(await std.text(), await spec.text(), station);
  } catch (error) { return { ok: false, error: { source: "ndbc", message: error instanceof Error ? error.message : "Fetch failed" } }; }
}

