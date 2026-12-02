/**
 * The Swell Scope engine. Pure and deterministic: bundle + spot + user + time
 * in, scored result out. No I/O, no clock reads (callers pass `at`/`now`),
 * every output stamped with ENGINE_VERSION so scores are auditable over time.
 */
import type { HourlyForecast } from "@/types/forecast";
import { swellScore, tideScore, windScore } from "./components";
import { computeConfidence } from "./confidence";
import { buildExplanation } from "./explain";
import { applySafety } from "./safety";
import {
  ANON_USER,
  ENGINE_VERSION,
  type Bundle,
  type ComponentScores,
  type ScopeResult,
  type ScopeUserContext,
  type ScopeWeights,
  type ScoreWindow,
  type SpotConfig,
} from "./types";

const HOUR = 60 * 60 * 1000;

/** Clamp negatives, normalize to sum 1. Falls back to defaults if degenerate. */
export function normalizeWeights(weights: ScopeWeights): ScopeWeights {
  const swell = Math.max(0, weights.swell);
  const wind = Math.max(0, weights.wind);
  const tide = Math.max(0, weights.tide);
  const sum = swell + wind + tide;
  if (sum <= 0) return { swell: 0.5, wind: 0.3, tide: 0.2 };
  return { swell: swell / sum, wind: wind / sum, tide: tide / sum };
}

/** Weighted composite over the components that exist (weights renormalized). */
function composite(components: ComponentScores, weights: ScopeWeights): number | null {
  const entries = (
    [
      ["swell", components.swell],
      ["wind", components.wind],
      ["tide", components.tide],
    ] as const
  ).filter((e): e is [keyof ScopeWeights, number] => e[1] !== null);
  if (entries.length === 0) return null;
  const wSum = entries.reduce((s, [k]) => s + weights[k], 0);
  if (wSum <= 0) return null;
  return entries.reduce((s, [k, v]) => s + v * (weights[k] / wSum), 0);
}

function nearestHour(bundle: Bundle, at: Date): HourlyForecast | null {
  let best: HourlyForecast | null = null;
  let bestDiff = Infinity;
  for (const h of bundle.hourly) {
    const diff = Math.abs(new Date(h.time).getTime() - at.getTime());
    if (diff < bestDiff) {
      best = h;
      bestDiff = diff;
    }
  }
  return bestDiff <= 2 * HOUR ? best : null;
}

function scoreHourRaw(
  bundle: Bundle,
  hour: HourlyForecast,
  spot: SpotConfig,
  user: ScopeUserContext,
  at: Date,
  now: Date,
): { components: ComponentScores; weights: ScopeWeights; raw: number | null } {
  const weights = normalizeWeights(user.weights);

  // fresh buoy obs blends the nowcast toward measured reality (now-time only)
  let buoyBlend: { observedHeightM: number; factor: number } | undefined;
  const hourTime = new Date(hour.time).getTime();
  if (
    bundle.buoyObs?.waveHeightM != null &&
    Math.abs(hourTime - now.getTime()) <= 2 * HOUR
  ) {
    const obsAgeH = (now.getTime() - new Date(bundle.buoyObs.time).getTime()) / HOUR;
    if (obsAgeH >= 0 && obsAgeH < 2) {
      buoyBlend = { observedHeightM: bundle.buoyObs.waveHeightM, factor: 0.4 };
    }
  }

  const components: ComponentScores = {
    swell: swellScore(hour, spot, user.skillLevel, buoyBlend),
    wind: windScore(hour, spot),
    tide: tideScore(bundle.tides, spot, at),
  };
  let raw = composite(components, weights);
  // Gates: a weighted average can't express "this alone ruins the session".
  // No waves (swell < 20) or a destroyed face (wind < 25) caps the total near
  // that component - perfect everything-else cannot buy it back.
  if (raw !== null && components.swell !== null && components.swell < 20) {
    raw = Math.min(raw, components.swell + 10);
  }
  if (raw !== null && components.wind !== null && components.wind < 25) {
    raw = Math.min(raw, components.wind + 10);
  }
  return { components, weights, raw };
}

/** Skill-adjusted "worth paddling out" threshold for window detection. */
const WINDOW_THRESHOLD: Record<ScopeUserContext["skillLevel"], number> = {
  beginner: 55,
  intermediate: 60,
  advanced: 60,
};

export function findBestWindows(
  bundle: Bundle,
  spot: SpotConfig,
  user: ScopeUserContext,
  now: Date,
): ScoreWindow[] {
  const horizon = now.getTime() + 7 * 24 * HOUR;
  const threshold = WINDOW_THRESHOLD[user.skillLevel];

  // score every future hour (safety caps applied per-hour so a hazard window
  // never gets recommended)
  const scored: { time: number; score: number }[] = [];
  for (const hour of bundle.hourly) {
    const t = new Date(hour.time).getTime();
    if (t < now.getTime() - HOUR || t > horizon) continue;
    const at = new Date(t);
    const { components, weights, raw } = scoreHourRaw(bundle, hour, spot, user, at, now);
    void components;
    void weights;
    if (raw === null) continue;
    const safety = applySafety({
      hazards: bundle.hazards,
      surfZone: bundle.surfZone,
      skillLevel: user.skillLevel,
      windSpeedMs: hour.windSpeedMs,
      at,
    });
    scored.push({ time: t, score: safety.cap ? Math.min(raw, safety.cap.cap) : raw });
  }
  scored.sort((a, b) => a.time - b.time);

  // contiguous runs >= threshold, min 2 hours
  const runs: ScoreWindow[] = [];
  let start: number | null = null;
  let sum = 0;
  let count = 0;
  const flush = (endTime: number) => {
    if (start !== null && count >= 2) {
      runs.push({
        start: new Date(start).toISOString(),
        end: new Date(endTime).toISOString(),
        avgScore: Math.round(sum / count),
      });
    }
    start = null;
    sum = 0;
    count = 0;
  };
  for (let i = 0; i < scored.length; i++) {
    const { time, score } = scored[i];
    const gap = i > 0 && time - scored[i - 1].time > HOUR;
    if (score >= threshold && !gap) {
      if (start === null) start = time;
      sum += score;
      count++;
    } else if (score >= threshold && gap) {
      flush(scored[i - 1].time);
      start = time;
      sum = score;
      count = 1;
    } else {
      flush(i > 0 ? scored[i - 1].time : time);
    }
  }
  if (scored.length > 0) flush(scored[scored.length - 1].time);

  // top 3 by average score, at most one per calendar day (ET)
  const dayOf = (iso: string) =>
    new Date(iso).toLocaleDateString("en-US", { timeZone: "America/New_York" });
  const byScore = [...runs].sort((a, b) => b.avgScore - a.avgScore);
  const picked: ScoreWindow[] = [];
  const daysUsed = new Set<string>();
  for (const w of byScore) {
    const day = dayOf(w.start);
    if (daysUsed.has(day)) continue;
    picked.push(w);
    daysUsed.add(day);
    if (picked.length === 3) break;
  }
  return picked.sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime());
}

export function scoreSpot(
  bundle: Bundle,
  spot: SpotConfig,
  user: ScopeUserContext = ANON_USER,
  at: Date,
  /** defaults to `at`; pass separately when scoring a future hour "from" now */
  now: Date = at,
): ScopeResult {
  const hour = nearestHour(bundle, at);
  const confidence = computeConfidence(bundle, at, now);

  if (!hour) {
    return {
      score: 0,
      components: { swell: null, wind: null, tide: null },
      weights: normalizeWeights(user.weights),
      confidence: {
        level: "low",
        pct: Math.min(confidence.pct, 25),
        reasons: [...confidence.reasons, "No forecast data within 2 hours of this time."],
      },
      hazards: [],
      capApplied: null,
      bestWindows: [],
      explanation: "No forecast data available for this time yet.",
      engineVersion: ENGINE_VERSION,
    };
  }

  const { components, weights, raw } = scoreHourRaw(bundle, hour, spot, user, at, now);
  const safety = applySafety({
    hazards: bundle.hazards,
    surfZone: bundle.surfZone,
    skillLevel: user.skillLevel,
    windSpeedMs: hour.windSpeedMs,
    at,
  });

  const uncapped = raw ?? 0;
  const capApplied = safety.cap && uncapped > safety.cap.cap ? safety.cap : null;
  const score = Math.round(capApplied ? safety.cap!.cap : uncapped);

  const bestWindows = findBestWindows(bundle, spot, user, now);

  return {
    score,
    components,
    weights,
    confidence,
    hazards: safety.chips,
    capApplied,
    bestWindows,
    explanation: buildExplanation({ hour, tides: bundle.tides, spot, at, cap: capApplied, bestWindows }),
    engineVersion: ENGINE_VERSION,
  };
}
