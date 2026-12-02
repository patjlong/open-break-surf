import { z } from "zod";
import type { Tides } from "@/types/forecast";
import type { SourceResult } from "./open-meteo";

export interface CoopsObsPayload { station: string; time: string; waterTempC: number | null; waterLevelFt: number | null }
const point = z.object({ t: z.string(), v: z.string() });
const eventsInput = z.object({ predictions: z.array(point.extend({ type: z.enum(["H", "L"]) })).min(1) });
const curveInput = z.object({ predictions: z.array(point).min(1) });
const obsInput = z.object({ data: z.array(point).min(1) });
const tidesOutput = z.object({ station: z.string(), events: z.array(z.object({ time: z.string().datetime(), heightFt: z.number().finite(), type: z.enum(["H", "L"]) })).min(1), curve: z.array(z.object({ time: z.string().datetime(), heightFt: z.number().finite() })).min(1) });
const obsOutput = z.object({ station: z.string(), time: z.string().datetime(), waterTempC: z.number().finite().nullable(), waterLevelFt: z.number().finite().nullable() });
function raw(value: unknown): unknown { if (typeof value !== "string") return value; try { return JSON.parse(value) as unknown; } catch { return undefined; } }
function iso(value: string): string { return new Date(`${value.replace(" ", "T")}:00Z`).toISOString(); }

export function parseCoopsPredictions(eventsRaw: unknown, curveRaw: unknown, station = "8638863"): SourceResult<Tides> {
  const events = eventsInput.safeParse(raw(eventsRaw)); const curve = curveInput.safeParse(raw(curveRaw));
  if (!events.success || !curve.success) return { ok: false, error: { source: "coops-predictions", message: "Invalid or truncated CO-OPS prediction response" } };
  const data = { station, events: events.data.predictions.map((x) => ({ time: iso(x.t), heightFt: Number(x.v), type: x.type })),
    curve: curve.data.predictions.map((x) => ({ time: iso(x.t), heightFt: Number(x.v) })) };
  const checked = tidesOutput.safeParse(data);
  return checked.success ? { ok: true, data: checked.data } : { ok: false, error: { source: "coops-predictions", message: z.prettifyError(checked.error) } };
}
export function parseCoopsObservations(tempRaw: unknown, levelRaw: unknown, station = "8638610"): SourceResult<CoopsObsPayload> {
  const temp = obsInput.safeParse(raw(tempRaw)); const level = obsInput.safeParse(raw(levelRaw));
  if (!temp.success || !level.success) return { ok: false, error: { source: "coops-obs", message: "Invalid or truncated CO-OPS observation response" } };
  const tempF = Number(temp.data.data[0].v); const levelFt = Number(level.data.data[0].v);
  if (!Number.isFinite(tempF) || !Number.isFinite(levelFt)) return { ok: false, error: { source: "coops-obs", message: "Invalid CO-OPS observation value" } };
  const checked = obsOutput.safeParse({ station, time: iso(temp.data.data[0].t), waterTempC: (tempF - 32) * 5 / 9, waterLevelFt: levelFt });
  return checked.success ? { ok: true, data: checked.data } : { ok: false, error: { source: "coops-obs", message: z.prettifyError(checked.error) } };
}
function coopsUrl(product: string, station: string): URL {
  const url = new URL("https://api.tidesandcurrents.noaa.gov/api/prod/datagetter");
  Object.entries({ product, station, datum: "MLLW", units: "english", time_zone: "gmt", format: "json", application: "openbreaksurf.com" }).forEach(([key, value]) => url.searchParams.set(key, value));
  return url;
}
async function json(url: URL, fetchImpl: typeof fetch): Promise<unknown> { const response = await fetchImpl(url, { signal: AbortSignal.timeout(15_000) }); if (!response.ok) throw new Error(`HTTP ${response.status}`); return response.json() as Promise<unknown>; }
export async function fetchCoopsPredictions(now = new Date(), fetchImpl: typeof fetch = fetch): Promise<SourceResult<Tides>> {
  try {
    const begin = now.toISOString().slice(0, 10).replaceAll("-", ""); const events = coopsUrl("predictions", "8638863");
    events.searchParams.set("begin_date", begin); events.searchParams.set("range", "336"); events.searchParams.set("interval", "hilo");
    const curve = coopsUrl("predictions", "8638863"); curve.searchParams.set("begin_date", begin); curve.searchParams.set("range", "48");
    const [a, b] = await Promise.all([json(events, fetchImpl), json(curve, fetchImpl)]); return parseCoopsPredictions(a, b);
  } catch (error) { return { ok: false, error: { source: "coops-predictions", message: error instanceof Error ? error.message : "Fetch failed" } }; }
}
export async function fetchCoopsObservations(fetchImpl: typeof fetch = fetch): Promise<SourceResult<CoopsObsPayload>> {
  try {
    const temp = coopsUrl("water_temperature", "8638610"); temp.searchParams.set("date", "latest");
    const level = coopsUrl("water_level", "8638610"); level.searchParams.set("date", "latest");
    const [a, b] = await Promise.all([json(temp, fetchImpl), json(level, fetchImpl)]); return parseCoopsObservations(a, b);
  } catch (error) { return { ok: false, error: { source: "coops-obs", message: error instanceof Error ? error.message : "Fetch failed" } }; }
}

