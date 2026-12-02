import type { SourceId, Staleness } from "@/types/forecast";

/**
 * Two distinct clocks per docs/data-sources.md:
 * - CADENCE: how often we refetch, and the basis for staleness badges
 *   (rule 5: fresh < 1x cadence, aging < 2x, stale >= 2x).
 * - TTL: how long a last-good payload stays servable (expires_at).
 * Collapsing these made NWS alerts up to 45 min late - never re-merge them.
 */
export const SOURCE_CADENCE_MS: Record<SourceId, number> = {
  "open-meteo-marine": 60 * 60_000,
  "open-meteo-weather": 60 * 60_000,
  ndbc: 30 * 60_000,
  "coops-predictions": 24 * 60 * 60_000,
  "coops-obs": 30 * 60_000,
  "nws-alerts": 15 * 60_000,
  "nws-srf": 60 * 60_000,
};

export const SOURCE_TTL_MS: Record<SourceId, number> = {
  "open-meteo-marine": 2 * 60 * 60_000,
  "open-meteo-weather": 2 * 60 * 60_000,
  ndbc: 90 * 60_000,
  "coops-predictions": 26 * 60 * 60_000,
  "coops-obs": 90 * 60_000,
  "nws-alerts": 45 * 60_000,
  "nws-srf": 3 * 60 * 60_000,
};

export const SOURCE_IDS = Object.keys(SOURCE_CADENCE_MS) as SourceId[];

export function sourceStaleness(source: SourceId, fetchedAt: string, now = new Date()): Staleness {
  const age = now.getTime() - new Date(fetchedAt).getTime();
  const cadence = SOURCE_CADENCE_MS[source];
  if (!Number.isFinite(age) || age >= 2 * cadence) return "stale";
  return age >= cadence ? "aging" : "fresh";
}

export function sourceIsDue(source: SourceId, fetchedAt: string | undefined, now = new Date()): boolean {
  return !fetchedAt || now.getTime() - new Date(fetchedAt).getTime() >= SOURCE_CADENCE_MS[source];
}
