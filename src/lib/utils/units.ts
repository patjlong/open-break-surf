/** Unit conversions. Internal storage is metric (see AGENTS.md); tides are ft/MLLW. */

export type UnitSystem = "imperial" | "metric";

export const mToFt = (m: number): number => m * 3.28084;
export const ftToM = (ft: number): number => ft / 3.28084;
export const msToKt = (ms: number): number => ms * 1.943844;
export const msToMph = (ms: number): number => ms * 2.236936;
export const cToF = (c: number): number => (c * 9) / 5 + 32;

export const roundHalf = (value: number): number => Math.round(value * 2) / 2;

const COMPASS = [
  "N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE",
  "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW",
] as const;

/** Degrees true (direction FROM) to 16-point compass label. */
export function degToCompass(deg: number): string {
  const normalized = ((deg % 360) + 360) % 360;
  return COMPASS[Math.round(normalized / 22.5) % 16];
}

/** Smallest absolute angle between two bearings, 0-180. */
export function angleBetween(a: number, b: number): number {
  const diff = Math.abs(a - b) % 360;
  return diff > 180 ? 360 - diff : diff;
}

/** Wave height for display: ft rounded to nearest 0.5 in imperial. */
export function formatWaveHeight(heightM: number | null, units: UnitSystem): string {
  if (heightM === null) return "--";
  if (units === "metric") return `${heightM.toFixed(1)} m`;
  const ft = mToFt(heightM);
  return `${(Math.round(ft * 2) / 2).toFixed(1).replace(/\.0$/, "")} ft`;
}

export function formatWind(speedMs: number | null, units: UnitSystem): string {
  if (speedMs === null) return "--";
  return units === "metric" ? `${speedMs.toFixed(0)} m/s` : `${msToKt(speedMs).toFixed(0)} kt`;
}

export function formatTemp(tempC: number | null, units: UnitSystem): string {
  if (tempC === null) return "--";
  return units === "metric" ? `${tempC.toFixed(0)}°C` : `${cToF(tempC).toFixed(0)}°F`;
}
