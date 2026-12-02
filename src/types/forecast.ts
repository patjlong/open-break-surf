/**
 * Canonical forecast types. Every work package consumes these; only the lead
 * session changes this file.
 *
 * Unit conventions (see AGENTS.md): metric internal - meters, m/s, Celsius.
 * ONE exception: tide heights are FEET relative to MLLW, because the CO-OPS
 * datum, the spots' ideal-tide ranges, and US surf culture are all ft/MLLW.
 * Display conversion happens at the edge via src/lib/utils/units.ts.
 */

export type SourceId =
  | "open-meteo-marine"
  | "open-meteo-weather"
  | "ndbc"
  | "coops-predictions"
  | "coops-obs"
  | "nws-alerts"
  | "nws-srf";

export type Staleness = "fresh" | "aging" | "stale";

/** Per-variable attribution - drives the provenance drawer and /sources page. */
export interface Provenance {
  /** dotted variable path, e.g. "swell.primary.height", "tides", "hazards" */
  variable: string;
  source: SourceId;
  /** human-readable agency/model, e.g. "NOAA NDBC buoy 44014 (observed)" */
  agency: string;
  station?: string;
  fetchedAt: string; // ISO 8601 UTC
  staleness: Staleness;
}

export interface SwellPartition {
  heightM: number | null;
  periodS: number | null;
  directionDeg: number | null; // direction swell is coming FROM, degrees true
}

export interface HourlyForecast {
  time: string; // ISO 8601 UTC
  waveHeightM: number | null; // combined significant wave height
  wavePeriodS: number | null;
  waveDirectionDeg: number | null;
  swellPrimary: SwellPartition;
  swellSecondary: SwellPartition;
  windWave: SwellPartition;
  swellPeakPeriodS: number | null;
  seaSurfaceTempC: number | null;
  windSpeedMs: number | null;
  windGustMs: number | null;
  windDirectionDeg: number | null; // direction wind is coming FROM, degrees true
  airTempC: number | null;
  weatherCode: number | null; // WMO code from Open-Meteo
  precipitationMm: number | null;
}

/** Tide heights in FEET, MLLW datum (see file header). */
export interface TidePoint {
  time: string;
  heightFt: number;
}

export interface TideEvent extends TidePoint {
  type: "H" | "L";
}

export interface Tides {
  station: string;
  events: TideEvent[]; // hi/lo, ~14 days
  curve: TidePoint[]; // 6-minute predicted curve, ~48 h
}

/** Latest NDBC buoy observation (ground truth next to the model). */
export interface BuoyObs {
  station: string;
  time: string;
  waveHeightM: number | null;
  dominantPeriodS: number | null;
  averagePeriodS: number | null;
  meanWaveDirectionDeg: number | null;
  swellHeightM: number | null;
  swellPeriodS: number | null;
  swellDirection: string | null; // NDBC .spec gives compass letters
  windWaveHeightM: number | null;
  windWavePeriodS: number | null;
  steepness: string | null; // e.g. "STEEP", "SWELL"
  waterTempC: number | null;
}

/** Active NWS alert relevant to the spot's zones. */
export interface Hazard {
  id: string;
  event: string; // e.g. "Rip Current Statement", "High Surf Advisory"
  severity: string | null;
  headline: string | null;
  description: string | null;
  onset: string | null;
  ends: string | null;
  zones: string[];
}

export interface SurfZoneForecast {
  issuedAt: string | null;
  ripCurrentRisk: "low" | "moderate" | "high" | null;
  rawText: string;
}

export interface SunTimes {
  date: string; // yyyy-mm-dd in spot timezone
  sunrise: string; // ISO 8601 UTC
  sunset: string; // ISO 8601 UTC
}

/**
 * The merged read-model one spot's UI consumes. Assembled by
 * src/lib/forecast/bundle.ts from forecast_cache rows. Never 500s on partial
 * data: missing sources leave nulls + an entry in `degraded`, and every
 * variable keeps its provenance.
 */
export interface SpotForecastBundle {
  spotSlug: string;
  generatedAt: string;
  hourly: HourlyForecast[];
  tides: Tides | null;
  buoyObs: BuoyObs | null;
  hazards: Hazard[];
  surfZone: SurfZoneForecast | null;
  sun: SunTimes[];
  /** best available water temp: buoy obs > CO-OPS obs > model SST */
  waterTempC: number | null;
  provenance: Provenance[];
  degraded: SourceId[];
}
