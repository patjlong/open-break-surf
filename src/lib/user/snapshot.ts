import type { SpotForecastBundle, TideEvent, TidePoint } from "@/types/forecast";

const TWO_HOURS_MS = 2 * 60 * 60 * 1_000;

function nearestByTime<T extends { time: string }>(
  values: T[],
  atMs: number,
  maximumDistanceMs?: number,
): T | null {
  let nearest: T | null = null;
  let distance = Infinity;
  for (const value of values) {
    const candidateDistance = Math.abs(new Date(value.time).getTime() - atMs);
    if (candidateDistance < distance) {
      nearest = value;
      distance = candidateDistance;
    }
  }
  return maximumDistanceMs === undefined || distance <= maximumDistanceMs ? nearest : null;
}

function surroundingEvents(events: TideEvent[], atMs: number) {
  let previous: TideEvent | null = null;
  let next: TideEvent | null = null;
  for (const event of events) {
    const eventMs = new Date(event.time).getTime();
    if (eventMs <= atMs && (!previous || eventMs > new Date(previous.time).getTime())) {
      previous = event;
    }
    if (eventMs > atMs && (!next || eventMs < new Date(next.time).getTime())) next = event;
  }
  return { previous, next };
}

function tideState(bundle: SpotForecastBundle, atMs: number): {
  station: string;
  nearestPoint: TidePoint | null;
  previousEvent: TideEvent | null;
  nextEvent: TideEvent | null;
} | null {
  if (!bundle.tides) return null;
  const events = surroundingEvents(bundle.tides.events, atMs);
  return {
    station: bundle.tides.station,
    nearestPoint: nearestByTime(bundle.tides.curve, atMs),
    previousEvent: events.previous,
    nextEvent: events.next,
  };
}

export function trimBundleForSession(bundle: SpotForecastBundle, at: Date) {
  const atMs = at.getTime();
  return {
    spotSlug: bundle.spotSlug,
    generatedAt: bundle.generatedAt,
    scoredAt: at.toISOString(),
    hour: nearestByTime(bundle.hourly, atMs, TWO_HOURS_MS),
    tideState: tideState(bundle, atMs),
    hazards: bundle.hazards.filter((hazard) => {
      const started = !hazard.onset || new Date(hazard.onset).getTime() <= atMs;
      const notEnded = !hazard.ends || new Date(hazard.ends).getTime() >= atMs;
      return started && notEnded;
    }),
    provenance: bundle.provenance,
    degraded: bundle.degraded,
  };
}
