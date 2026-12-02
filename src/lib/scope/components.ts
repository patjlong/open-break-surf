/**
 * Component scorers: swell, wind, tide. Each returns 0-100 or null when the
 * data to score it is missing (the engine renormalizes weights over the
 * components that exist).
 */
import type { HourlyForecast, Tides } from "@/types/forecast";
import { angleBetween, msToKt } from "@/lib/utils/units";
import type { SkillLevel, SpotConfig } from "./types";

/** [rampStart, plateauStart, plateauEnd, rampEnd] in meters of combined swell height. */
const HEIGHT_TRAPEZOIDS: Record<SkillLevel, [number, number, number, number]> = {
  beginner: [0.15, 0.3, 0.9, 1.8],
  intermediate: [0.3, 0.6, 1.5, 2.7],
  advanced: [0.45, 0.9, 2.4, 4.5],
};

function trapezoid(x: number, [a, b, c, d]: [number, number, number, number]): number {
  if (x <= a || x >= d) return 0;
  if (x < b) return (x - a) / (b - a);
  if (x <= c) return 1;
  return (d - x) / (d - c);
}

/** Energy-weighted combined swell height: energy scales with h^2. */
export function combinedSwellHeightM(hour: HourlyForecast): number | null {
  const parts = [hour.swellPrimary.heightM, hour.swellSecondary.heightM].filter(
    (h): h is number => h !== null && h > 0,
  );
  if (parts.length === 0) return hour.waveHeightM;
  return Math.sqrt(parts.reduce((sum, h) => sum + h * h, 0));
}

function periodMultiplier(periodS: number | null): number {
  if (periodS === null) return 0.85; // unknown period: mild penalty, not a zero
  if (periodS < 6) return 0.6; // windswell mush
  if (periodS < 8) return 0.8;
  if (periodS <= 11) return 1.0;
  return 1.05; // long-period groundswell bonus (final score clamps at 100)
}

/** 1.0 inside the spot's swell window, cosine falloff outside, floor 0.3. */
export function directionAlignment(
  directionDeg: number | null,
  spot: SpotConfig,
): number {
  if (directionDeg === null) return 0.85;
  const { swellWindowMinDeg: min, swellWindowMaxDeg: max } = spot;
  const inWindow =
    min <= max
      ? directionDeg >= min && directionDeg <= max
      : directionDeg >= min || directionDeg <= max; // window wraps 360
  if (inWindow) return 1.0;
  const distToEdge = Math.min(angleBetween(directionDeg, min), angleBetween(directionDeg, max));
  const falloff = Math.cos((Math.min(distToEdge, 90) / 90) * (Math.PI / 2));
  return Math.max(0.3, falloff);
}

export function swellScore(
  hour: HourlyForecast,
  spot: SpotConfig,
  skill: SkillLevel,
  /** fresh buoy observed height blends the nowcast toward reality (0-1 blend factor) */
  buoyBlend?: { observedHeightM: number; factor: number },
): number | null {
  let height = combinedSwellHeightM(hour);
  if (height === null) return null;
  if (buoyBlend) {
    height = height * (1 - buoyBlend.factor) + buoyBlend.observedHeightM * buoyBlend.factor;
  }
  const period = hour.swellPrimary.periodS ?? hour.wavePeriodS;
  const direction = hour.swellPrimary.directionDeg ?? hour.waveDirectionDeg;
  const base = trapezoid(height, HEIGHT_TRAPEZOIDS[skill]) * 100;
  const score = base * periodMultiplier(period) * directionAlignment(direction, spot);
  return Math.max(0, Math.min(100, score));
}

export function windScore(hour: HourlyForecast, spot: SpotConfig): number | null {
  if (hour.windSpeedMs === null) return null;
  const speedKt = msToKt(hour.windSpeedMs);

  let score: number;
  if (speedKt < 4) {
    score = 96; // glassy: direction irrelevant
  } else if (hour.windDirectionDeg === null) {
    score = 60; // wind but unknown direction: neutral-poor
  } else {
    // offshore = wind coming FROM the landward direction (opposite of facing)
    const offshoreFrom = (spot.facingDeg + 180) % 360;
    const offAngle = angleBetween(hour.windDirectionDeg, offshoreFrom); // 0 offshore, 180 onshore
    if (offAngle <= 45) {
      // offshore
      if (speedKt <= 15) score = 92;
      else if (speedKt <= 25) score = 92 - (speedKt - 15) * 3.5;
      else score = 45;
    } else if (offAngle <= 135) {
      // cross-shore
      score = speedKt <= 8 ? 70 : Math.max(30, 70 - (speedKt - 8) * 2.5);
    } else {
      // onshore
      if (speedKt <= 5) score = 70;
      else if (speedKt <= 10) score = 55;
      else if (speedKt <= 15) score = 35;
      else score = 15;
    }
  }

  // gustiness penalty: gusts >1.5x sustained chop up the face
  if (
    hour.windGustMs !== null &&
    hour.windSpeedMs > 2 &&
    hour.windGustMs / hour.windSpeedMs > 1.5
  ) {
    const ratio = hour.windGustMs / hour.windSpeedMs;
    score -= Math.min(10, (ratio - 1.5) * 20);
  }

  return Math.max(0, Math.min(100, score));
}

/** Interpolated tide height (ft MLLW) at `at` from the 6-minute curve. */
export function tideHeightAt(tides: Tides, at: Date): number | null {
  const points = tides.curve.length > 0 ? tides.curve : tides.events;
  if (points.length === 0) return null;
  const t = at.getTime();
  let before = null;
  let after = null;
  for (const p of points) {
    const pt = new Date(p.time).getTime();
    if (pt <= t && (before === null || pt > new Date(before.time).getTime())) before = p;
    if (pt >= t && (after === null || pt < new Date(after.time).getTime())) after = p;
  }
  if (before && after) {
    const t0 = new Date(before.time).getTime();
    const t1 = new Date(after.time).getTime();
    if (t1 === t0) return before.heightFt;
    const frac = (t - t0) / (t1 - t0);
    return before.heightFt + (after.heightFt - before.heightFt) * frac;
  }
  return (before ?? after)?.heightFt ?? null;
}

/** Rising tide at `at`? Compares curve points around the moment. */
export function isTideRising(tides: Tides, at: Date): boolean | null {
  const h0 = tideHeightAt(tides, at);
  const h1 = tideHeightAt(tides, new Date(at.getTime() + 30 * 60 * 1000));
  if (h0 === null || h1 === null) return null;
  return h1 > h0;
}

export function tideScore(tides: Tides | null, spot: SpotConfig, at: Date): number | null {
  if (!tides) return null;
  const height = tideHeightAt(tides, at);
  if (height === null) return null;
  const shoulders: [number, number, number, number] = [
    spot.idealTideMinFt - 1,
    spot.idealTideMinFt,
    spot.idealTideMaxFt,
    spot.idealTideMaxFt + 1,
  ];
  let score = trapezoid(height, shoulders) * 100;
  if (isTideRising(tides, at) === true) score += 5; // VB beach breaks favor the push
  return Math.max(0, Math.min(100, score));
}
