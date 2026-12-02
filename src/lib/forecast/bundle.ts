import { SPOTS } from "@/config/spots";
import { SOURCE_IDS, sourceStaleness } from "@/lib/ingest/cadence";
import { createPublicClient } from "@/lib/supabase/public";
import { createClient } from "@/lib/supabase/server";
import type { MarinePayload, WeatherPayload } from "@/lib/sources/open-meteo";
import type { CoopsObsPayload } from "@/lib/sources/coops";
import type {
  BuoyObs, Hazard, HourlyForecast, Provenance, SourceId, SpotForecastBundle,
  SurfZoneForecast, Tides,
} from "@/types/forecast";

export interface ForecastCacheRow {
  source: SourceId;
  payload: unknown;
  fetched_at: string;
  expires_at?: string;
  status: "ok" | "stale" | "error";
}

const AGENCY: Record<SourceId, { agency: string; station?: string; variables: string[] }> = {
  "open-meteo-marine": { agency: "Open-Meteo marine model", variables: ["wave", "swell", "waterTemp"] },
  "open-meteo-weather": { agency: "Open-Meteo GFS/ICON blend", variables: ["wind", "weather", "sun"] },
  ndbc: { agency: "NOAA NDBC buoy 44014 (observed)", station: "44014", variables: ["buoyObs", "waterTemp"] },
  "coops-predictions": { agency: "NOAA CO-OPS station 8638863", station: "8638863", variables: ["tides"] },
  "coops-obs": { agency: "NOAA CO-OPS station 8638610", station: "8638610", variables: ["waterTemp"] },
  "nws-alerts": { agency: "National Weather Service Wakefield", variables: ["hazards"] },
  "nws-srf": { agency: "National Weather Service Wakefield surf-zone forecast", variables: ["surfZone"] },
};
const emptyPartition = () => ({ heightM: null, periodS: null, directionDeg: null });
function emptyHour(time: string): HourlyForecast {
  return { time, waveHeightM: null, wavePeriodS: null, waveDirectionDeg: null,
    swellPrimary: emptyPartition(), swellSecondary: emptyPartition(), windWave: emptyPartition(),
    swellPeakPeriodS: null, seaSurfaceTempC: null, windSpeedMs: null, windGustMs: null,
    windDirectionDeg: null, airTempC: null, weatherCode: null, precipitationMm: null };
}
function rowFor(rows: ForecastCacheRow[], source: SourceId, now: Date): ForecastCacheRow | undefined {
  const row = rows.find((item) => item.source === source);
  return row && sourceStaleness(source, row.fetched_at, now) !== "stale" ? row : undefined;
}
function payload<T>(row: ForecastCacheRow | undefined): T | undefined { return row?.payload as T | undefined; }

export function assembleSpotBundle(spotSlug: string, rows: ForecastCacheRow[], now = new Date()): SpotForecastBundle {
  const generatedAt = now.toISOString();
  const usable = new Map<SourceId, ForecastCacheRow>();
  for (const source of SOURCE_IDS) { const row = rowFor(rows, source, now); if (row) usable.set(source, row); }
  const marine = payload<MarinePayload>(usable.get("open-meteo-marine"));
  const weather = payload<WeatherPayload>(usable.get("open-meteo-weather"));
  const hours = new Map<string, HourlyForecast>();
  for (const item of marine?.hourly ?? []) {
    hours.set(item.time, { ...emptyHour(item.time), ...item });
  }
  for (const item of weather?.hourly ?? []) {
    const current = hours.get(item.time) ?? emptyHour(item.time);
    hours.set(item.time, { ...current, ...item });
  }
  const ndbc = payload<BuoyObs>(usable.get("ndbc")) ?? null;
  const observations = payload<CoopsObsPayload>(usable.get("coops-obs"));
  const tides = payload<Tides>(usable.get("coops-predictions")) ?? null;
  const hazards = payload<Hazard[]>(usable.get("nws-alerts")) ?? [];
  const surfZone = payload<SurfZoneForecast>(usable.get("nws-srf")) ?? null;
  const modelTemp = marine?.hourly.find((hour) => hour.seaSurfaceTempC != null)?.seaSurfaceTempC ?? null;
  const degraded = SOURCE_IDS.filter((source) => {
    const row = rows.find((item) => item.source === source);
    return !row || row.status !== "ok" || sourceStaleness(source, row.fetched_at, now) === "stale";
  });
  const provenance: Provenance[] = [];
  for (const source of SOURCE_IDS) {
    const row = rows.find((item) => item.source === source);
    const meta = AGENCY[source];
    for (const variable of meta.variables) provenance.push({
      variable, source, agency: meta.agency, station: meta.station,
      fetchedAt: row?.fetched_at ?? generatedAt,
      staleness: row ? sourceStaleness(source, row.fetched_at, now) : "stale",
    });
  }
  return {
    spotSlug, generatedAt, hourly: [...hours.values()].sort((a, b) => a.time.localeCompare(b.time)),
    tides, buoyObs: ndbc, hazards, surfZone, sun: weather?.sun ?? [],
    waterTempC: ndbc?.waterTempC ?? observations?.waterTempC ?? modelTemp,
    provenance, degraded,
  };
}

function triggerSelfHeal(): void {
  const secret = process.env.CRON_SECRET;
  const host = process.env.NEXT_PUBLIC_SITE_URL ?? (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined);
  if (!secret || !host) return;
  void fetch(`${host}/api/ingest/tick`, { method: "POST", headers: { Authorization: `Bearer ${secret}` } }).catch(() => undefined);
}

type BundleClient = Pick<Awaited<ReturnType<typeof createClient>>, "from">;

async function getSpotBundleWith(client: BundleClient, spotSlug: string): Promise<SpotForecastBundle> {
  const now = new Date();
  try {
    const spotResult = await client.from("spots").select("id").eq("slug", spotSlug).maybeSingle();
    if (!spotResult.data) return assembleSpotBundle(spotSlug, [], now);
    const cacheResult = await client.from("forecast_cache").select("source,payload,fetched_at,expires_at,status").eq("spot_id", spotResult.data.id);
    const rows = (cacheResult.data ?? []) as ForecastCacheRow[];
    if (SOURCE_IDS.some((source) => !rows.some((row) => row.source === source && sourceStaleness(source, row.fetched_at, now) !== "stale"))) triggerSelfHeal();
    return assembleSpotBundle(spotSlug, rows, now);
  } catch {
    return assembleSpotBundle(spotSlug, [], now);
  }
}

export async function getSpotBundle(spotSlug: string): Promise<SpotForecastBundle> {
  try {
    return await getSpotBundleWith(await createClient(), spotSlug);
  } catch {
    return assembleSpotBundle(spotSlug, [], new Date());
  }
}

/**
 * Cookie-free variants for PUBLIC/ISR surfaces (/tv, api/tv/bundle): the
 * cookie-bound server client silently forces routes dynamic (council finding).
 */
export async function getSpotBundlePublic(spotSlug: string): Promise<SpotForecastBundle> {
  return getSpotBundleWith(createPublicClient(), spotSlug);
}

export async function getAllBundles(): Promise<SpotForecastBundle[]> {
  return Promise.all(SPOTS.map((spot) => getSpotBundle(spot.slug)));
}

export async function getAllBundlesPublic(): Promise<SpotForecastBundle[]> {
  const client = createPublicClient();
  return Promise.all(SPOTS.map((spot) => getSpotBundleWith(client, spot.slug)));
}
