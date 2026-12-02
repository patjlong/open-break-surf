import type { HourlyForecast, Provenance, Tides } from "@/types/forecast";

const COMPASS = [
  "N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE",
  "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW",
] as const;

export function metersToFeet(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "-";
  const feet = value * 3.28084;
  const rounded = Math.round(feet * 2) / 2;
  return `${Number.isInteger(rounded) ? rounded.toFixed(0) : rounded.toFixed(1)} ft`;
}

export function metersPerSecondToKnots(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "-";
  return `${Math.round(value * 1.943844)} kt`;
}

export function celsiusToFahrenheit(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "-";
  return `${Math.round((value * 9) / 5 + 32)}°F`;
}

export function degreesToCompass(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "-";
  const normalized = ((value % 360) + 360) % 360;
  return COMPASS[Math.round(normalized / 22.5) % COMPASS.length];
}

export function formatPeriod(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "-";
  return `${Math.round(value)}s`;
}

export function nearestHour(hours: HourlyForecast[], at: Date): HourlyForecast | null {
  let nearest: HourlyForecast | null = null;
  let smallestDifference = Number.POSITIVE_INFINITY;
  for (const hour of hours) {
    const difference = Math.abs(new Date(hour.time).getTime() - at.getTime());
    if (Number.isFinite(difference) && difference < smallestDifference) {
      nearest = hour;
      smallestDifference = difference;
    }
  }
  return smallestDifference <= 2 * 60 * 60 * 1000 ? nearest : null;
}

function tideHeightAt(tides: Tides, at: Date): number | null {
  const points = tides.curve.length > 0 ? tides.curve : tides.events;
  if (points.length === 0) return null;
  const target = at.getTime();
  const ordered = [...points].sort(
    (first, second) => new Date(first.time).getTime() - new Date(second.time).getTime(),
  );
  const before = [...ordered].reverse().find((point) => new Date(point.time).getTime() <= target);
  const after = ordered.find((point) => new Date(point.time).getTime() >= target);
  if (before && after) {
    const beforeTime = new Date(before.time).getTime();
    const afterTime = new Date(after.time).getTime();
    if (beforeTime === afterTime) return before.heightFt;
    const progress = (target - beforeTime) / (afterTime - beforeTime);
    return before.heightFt + (after.heightFt - before.heightFt) * progress;
  }
  return (before ?? after)?.heightFt ?? null;
}

export function formatTideState(tides: Tides | null, at: Date): string {
  if (!tides) return "-";
  const current = tideHeightAt(tides, at);
  const later = tideHeightAt(tides, new Date(at.getTime() + 30 * 60 * 1000));
  if (current === null || !Number.isFinite(current)) return "-";
  let state = "steady";
  if (later !== null && Number.isFinite(later)) {
    if (later > current + 0.03) state = "rising";
    if (later < current - 0.03) state = "falling";
  }
  return `${current.toFixed(1)} ft ${state}`;
}

export function formatSourceTime(value: string, reference = new Date()): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "time unavailable";
  const includeDate = reference.getTime() - date.getTime() >= 12 * 60 * 60 * 1_000;
  return new Intl.DateTimeFormat("en-US", {
    ...(includeDate ? { month: "short", day: "numeric" } : {}),
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/New_York",
    timeZoneName: includeDate ? undefined : "short",
  }).format(date);
}

export function latestProvenance(provenance: Provenance[], variable: string): Provenance | null {
  const matches = provenance.filter((item) => item.variable === variable);
  if (matches.length === 0) return null;
  return [...matches].sort(
    (first, second) => new Date(second.fetchedAt).getTime() - new Date(first.fetchedAt).getTime(),
  )[0];
}
