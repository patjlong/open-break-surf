import type { SupabaseClient } from "@supabase/supabase-js";
import { SPOTS } from "@/config/spots";
import { assembleSpotBundle, type ForecastCacheRow } from "@/lib/forecast/bundle";
import { scoreSpot } from "@/lib/scope/engine";
import { ANON_USER } from "@/lib/scope/types";
import { fetchCoopsObservations, fetchCoopsPredictions } from "@/lib/sources/coops";
import { fetchNdbc } from "@/lib/sources/ndbc";
import { fetchNwsAlerts, fetchNwsSurfZone } from "@/lib/sources/nws";
import { fetchOpenMeteoMarine, fetchOpenMeteoWeather, type SourceResult } from "@/lib/sources/open-meteo";
import type { SourceId } from "@/types/forecast";
import { SOURCE_IDS, SOURCE_TTL_MS, sourceIsDue } from "./cadence";
import { runPostIngestHooks } from "./hooks";

interface SpotRow { id: string; slug: string; lat: number; lon: number }
interface CacheRow extends ForecastCacheRow { spot_id: string }
type Fetcher = () => Promise<SourceResult<unknown>>;
export interface IngestFetchers { [source: string]: Fetcher }
export interface TickResult { locked: boolean; refreshed: SourceId[]; skipped: SourceId[]; errors: Partial<Record<SourceId | "tick", string>> }

function defaultFetchers(spots: SpotRow[], now: Date): IngestFetchers {
  const locations = spots.map((spot) => ({ latitude: spot.lat, longitude: spot.lon }));
  return {
    "open-meteo-marine": () => fetchOpenMeteoMarine(locations),
    "open-meteo-weather": () => fetchOpenMeteoWeather(locations),
    ndbc: () => fetchNdbc(),
    "coops-predictions": () => fetchCoopsPredictions(now),
    "coops-obs": () => fetchCoopsObservations(),
    "nws-alerts": () => fetchNwsAlerts(),
    "nws-srf": () => fetchNwsSurfZone(),
  };
}
function payloadsForSpots(source: SourceId, data: unknown, spots: SpotRow[]): unknown[] {
  if (source === "open-meteo-marine" || source === "open-meteo-weather") {
    const values = Array.isArray(data) ? data : [];
    if (values.length !== spots.length) throw new Error(`Expected ${spots.length} batched locations, received ${values.length}`);
    return values;
  }
  return spots.map(() => data);
}
async function finishRun(client: SupabaseClient, id: number | undefined, ok: boolean, detail: unknown, now: Date): Promise<void> {
  if (id == null) return;
  await client.from("ingest_runs").update({ finished_at: now.toISOString(), ok, detail }).eq("id", id);
}
async function sourceRun(client: SupabaseClient, source: SourceId, now: Date): Promise<number | undefined> {
  const result = await client.from("ingest_runs").insert({ source, started_at: now.toISOString() }).select("id").single();
  return result.data?.id as number | undefined;
}
async function markFailure(client: SupabaseClient, source: SourceId, spots: SpotRow[]): Promise<void> {
  await Promise.all(spots.map((spot) => client.from("forecast_cache").update({ status: "error" }).eq("spot_id", spot.id).eq("source", source)));
}
async function snapshotScores(client: SupabaseClient, spots: SpotRow[], now: Date): Promise<void> {
  // Hour-truncated for_time + unique(spot_id, for_time) index + ignoreDuplicates
  // makes this idempotent per spot per hour - concurrent ticks and partial
  // crashes cannot double-insert or skip remaining spots.
  const hourIso = new Date(Math.floor(now.getTime() / 3_600_000) * 3_600_000).toISOString();
  for (const spot of spots) {
    const config = SPOTS.find((item) => item.slug === spot.slug);
    if (!config) continue;
    const existing = await client.from("scope_scores").select("id").eq("spot_id", spot.id).eq("for_time", hourIso).limit(1).maybeSingle();
    if (existing.data) continue;
    const cache = await client.from("forecast_cache").select("source,payload,fetched_at,expires_at,status").eq("spot_id", spot.id);
    const bundle = assembleSpotBundle(spot.slug, (cache.data ?? []) as ForecastCacheRow[], now);
    const score = scoreSpot(bundle, config, ANON_USER, now, now);
    await client.from("scope_scores").upsert({
      spot_id: spot.id, for_time: hourIso, score: score.score, components: score.components,
      confidence: score.confidence.level, engine_version: score.engineVersion,
    }, { onConflict: "spot_id,for_time", ignoreDuplicates: true });
  }
}
export async function runIngestTick(
  client: SupabaseClient,
  options: { now?: Date; fetchers?: IngestFetchers; lockMinutes?: number } = {},
): Promise<TickResult> {
  const now = options.now ?? new Date();
  const output: TickResult = { locked: false, refreshed: [], skipped: [], errors: {} };
  let tickId: number | undefined;
  try {
    // Atomic claim: clear stale locks, then insert - the partial unique index
    // (ingest_runs_active_tick_idx) guarantees exactly one active tick; a
    // 23505 conflict means someone else holds the lock.
    const lockSince = new Date(now.getTime() - (options.lockMinutes ?? 20) * 60_000).toISOString();
    await client.from("ingest_runs")
      .update({ finished_at: now.toISOString(), ok: false, detail: { error: "stale lock cleared" } })
      .eq("source", "tick").is("finished_at", null).lt("started_at", lockSince);
    const claimed = await client.from("ingest_runs").insert({ source: "tick", started_at: now.toISOString() }).select("id").single();
    if (claimed.error) {
      if (claimed.error.code === "23505") return { ...output, locked: true };
      output.errors.tick = `Could not claim ingest lock: ${claimed.error.message}`;
      return output;
    }
    tickId = claimed.data?.id as number | undefined;
    if (tickId == null) { output.errors.tick = "Could not claim ingest lock"; return output; }
    await client.from("ingest_runs").delete().lt("started_at", new Date(now.getTime() - 30 * 24 * 60 * 60_000).toISOString()).neq("id", tickId);
    const spotResult = await client.from("spots").select("id,slug,lat,lon").eq("is_active", true).order("sort_order");
    const spots = (spotResult.data ?? []) as SpotRow[];
    const cacheResult = await client.from("forecast_cache").select("spot_id,source,payload,fetched_at,expires_at,status").in("spot_id", spots.map((spot) => spot.id));
    const cache = (cacheResult.data ?? []) as CacheRow[];
    const fetchers = { ...defaultFetchers(spots, now), ...options.fetchers };
    for (const source of SOURCE_IDS) {
      const rows = spots.map((spot) => cache.find((row) => row.spot_id === spot.id && row.source === source));
      if (rows.length > 0 && rows.every((row) => row && !sourceIsDue(source, row.fetched_at, now))) { output.skipped.push(source); continue; }
      const runId = await sourceRun(client, source, now);
      try {
        const result = await fetchers[source]();
        if (!result.ok) throw new Error(result.error.message);
        const payloads = payloadsForSpots(source, result.data, spots);
        const expiresAt = new Date(now.getTime() + SOURCE_TTL_MS[source]).toISOString();
        const upsert = await client.from("forecast_cache").upsert(spots.map((spot, index) => ({
          spot_id: spot.id, source, payload: payloads[index], fetched_at: now.toISOString(), expires_at: expiresAt, status: "ok",
        })), { onConflict: "spot_id,source" });
        if (upsert.error) throw upsert.error;
        if (source === "nws-alerts" && Array.isArray(result.data)) {
          await client.from("marine_hazards").upsert(result.data.map((hazard) => ({ ...(hazard as Record<string, unknown>), raw: hazard, fetched_at: now.toISOString() })));
          // prune expired hazards so downstream readers never see dead alerts as active
          await client.from("marine_hazards").delete().not("ends", "is", null).lt("ends", now.toISOString());
        }
        output.refreshed.push(source); await finishRun(client, runId, true, { rows: spots.length }, now);
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unknown ingest error";
        output.errors[source] = message; await markFailure(client, source, spots); await finishRun(client, runId, false, { error: message }, now);
      }
    }
    await snapshotScores(client, spots, now);
    await runPostIngestHooks({ now, refreshed: output.refreshed });
    await finishRun(client, tickId, Object.keys(output.errors).length === 0, output, now);
    return output;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown tick error";
    output.errors.tick ??= message;
    await finishRun(client, tickId, false, { error: message }, now).catch(() => undefined);
    return output;
  }
}

