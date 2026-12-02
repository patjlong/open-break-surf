import { z } from "zod";
import type { Hazard, SurfZoneForecast } from "@/types/forecast";
import type { SourceResult } from "./open-meteo";

const maybe = z.string().nullable().optional();
const alertsInput = z.object({ features: z.array(z.object({ properties: z.object({
  id: z.string(), event: z.string(), severity: maybe, headline: maybe, description: maybe,
  onset: maybe, ends: maybe, affectedZones: z.array(z.string()).optional(),
}) })) });
const productInput = z.object({ issuanceTime: maybe, productText: z.string().min(20) });
const hazardsOutput = z.array(z.object({ id: z.string(), event: z.string(), severity: z.string().nullable(), headline: z.string().nullable(), description: z.string().nullable(), onset: z.string().datetime().nullable(), ends: z.string().datetime().nullable(), zones: z.array(z.string()) }));
const surfOutput = z.object({ issuedAt: z.string().datetime().nullable(), ripCurrentRisk: z.enum(["low", "moderate", "high"]).nullable(), rawText: z.string().min(20) });
function raw(value: unknown): unknown { if (typeof value !== "string") return value; try { return JSON.parse(value) as unknown; } catch { return undefined; } }
function date(value: string | null | undefined): string | null { if (!value) return null; const result = new Date(value); return Number.isNaN(result.getTime()) ? null : result.toISOString(); }

export function parseNwsAlerts(input: unknown): SourceResult<Hazard[]> {
  const values = Array.isArray(input) ? input : [input]; const parsed = values.map((value) => alertsInput.safeParse(raw(value)));
  if (parsed.some((item) => !item.success)) return { ok: false, error: { source: "nws-alerts", message: "Invalid or truncated NWS alerts response" } };
  const hazards = parsed.flatMap((item) => item.success ? item.data.features : []).map(({ properties }) => ({
    id: properties.id, event: properties.event, severity: properties.severity ?? null, headline: properties.headline ?? null,
    description: properties.description ?? null, onset: date(properties.onset), ends: date(properties.ends), zones: properties.affectedZones ?? [],
  }));
  const checked = hazardsOutput.safeParse([...new Map(hazards.map((item) => [item.id, item])).values()]);
  return checked.success ? { ok: true, data: checked.data } : { ok: false, error: { source: "nws-alerts", message: z.prettifyError(checked.error) } };
}
export interface RipRiskPeriod { period: string; risk: "low" | "moderate" | "high" }
export interface BeachRipRisks { beaches: string[]; periods: RipRiskPeriod[] }
export function extractRipCurrentRisks(text: string): BeachRipRisks[] {
  const output: BeachRipRisks[] = [];
  for (const section of text.split(/\n\$\$\s*/)) {
    const beachMatch = section.match(/Including the beaches of ([\s\S]*?)\n\d{3,4} [AP]M /i);
    if (!beachMatch) continue;
    const beaches = beachMatch[1].replace(/\s*\n\s*/g, " ").split(/,| and /i).map((x) => x.trim()).filter(Boolean);
    const periods: RipRiskPeriod[] = [];
    for (const match of section.matchAll(/\.([A-Z][A-Z ]+)\.\.\.\s*[\s\S]*?Rip Current Risk\*?\.*\s*(Low|Moderate|High)\./gi)) {
      periods.push({ period: match[1].trim().toLowerCase(), risk: match[2].toLowerCase() as RipRiskPeriod["risk"] });
    }
    if (periods.length) output.push({ beaches, periods });
  }
  return output;
}
export function parseNwsSurfZone(input: unknown, beach = "Virginia Beach"): SourceResult<SurfZoneForecast> {
  const parsed = productInput.safeParse(raw(input));
  if (!parsed.success) return { ok: false, error: { source: "nws-srf", message: "Invalid or truncated NWS surf-zone product" } };
  const all = extractRipCurrentRisks(parsed.data.productText);
  const selected = all.find((item) => item.beaches.some((name) => name.toLowerCase().includes(beach.toLowerCase())))
    ?? all.find((item) => item.beaches.some((name) => /virginia beach|sandbridge/i.test(name)));
  const checked = surfOutput.safeParse({ issuedAt: date(parsed.data.issuanceTime), ripCurrentRisk: selected?.periods[0]?.risk ?? null, rawText: parsed.data.productText });
  return checked.success ? { ok: true, data: checked.data } : { ok: false, error: { source: "nws-srf", message: z.prettifyError(checked.error) } };
}
function headers(): HeadersInit { return { Accept: "application/geo+json", "User-Agent": process.env.NWS_USER_AGENT ?? "" }; }
async function json(url: string, fetchImpl: typeof fetch): Promise<unknown> {
  const response = await fetchImpl(url, { headers: headers(), signal: AbortSignal.timeout(15_000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`); return response.json() as Promise<unknown>;
}
export async function fetchNwsAlerts(fetchImpl: typeof fetch = fetch): Promise<SourceResult<Hazard[]>> {
  if (!process.env.NWS_USER_AGENT) return { ok: false, error: { source: "nws-alerts", message: "NWS_USER_AGENT is not configured" } };
  try { return parseNwsAlerts(await Promise.all(["VAZ098", "ANZ656"].map((zone) => json(`https://api.weather.gov/alerts/active?zone=${zone}`, fetchImpl)))); }
  catch (error) { return { ok: false, error: { source: "nws-alerts", message: error instanceof Error ? error.message : "Fetch failed" } }; }
}
export async function fetchNwsSurfZone(beach = "Virginia Beach", fetchImpl: typeof fetch = fetch): Promise<SourceResult<SurfZoneForecast>> {
  if (!process.env.NWS_USER_AGENT) return { ok: false, error: { source: "nws-srf", message: "NWS_USER_AGENT is not configured" } };
  try {
    const list = z.object({ "@graph": z.array(z.object({ "@id": z.string().url() })).min(1) }).safeParse(await json("https://api.weather.gov/products/types/SRF/locations/AKQ", fetchImpl));
    if (!list.success) return { ok: false, error: { source: "nws-srf", message: "Invalid NWS product list" } };
    return parseNwsSurfZone(await json(list.data["@graph"][0]["@id"], fetchImpl), beach);
  } catch (error) { return { ok: false, error: { source: "nws-srf", message: error instanceof Error ? error.message : "Fetch failed" } }; }
}

