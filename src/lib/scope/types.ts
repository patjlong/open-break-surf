import type { SpotForecastBundle } from "@/types/forecast";

export const ENGINE_VERSION = "scope-v1.0";

export type SkillLevel = "beginner" | "intermediate" | "advanced";

export interface ScopeWeights {
  swell: number;
  wind: number;
  tide: number;
}

export const DEFAULT_WEIGHTS: ScopeWeights = { swell: 0.5, wind: 0.3, tide: 0.2 };

export interface ScopeUserContext {
  skillLevel: SkillLevel;
  weights: ScopeWeights;
}

/** Anonymous/TV context: intermediate defaults. */
export const ANON_USER: ScopeUserContext = {
  skillLevel: "intermediate",
  weights: DEFAULT_WEIGHTS,
};

/** Mirror of the spots table fields the engine needs (typed, no I/O). */
export interface SpotConfig {
  slug: string;
  name: string;
  facingDeg: number;
  swellWindowMinDeg: number;
  swellWindowMaxDeg: number;
  idealTideMinFt: number;
  idealTideMaxFt: number;
}

export interface ComponentScores {
  swell: number | null;
  wind: number | null;
  tide: number | null;
}

export type ChipSeverity = "info" | "caution" | "danger";

export interface HazardChip {
  id: string;
  event: string;
  message: string;
  severity: ChipSeverity;
}

export interface CapApplied {
  cap: number;
  reason: string;
}

export interface ConfidenceResult {
  level: "high" | "medium" | "low";
  pct: number;
  reasons: string[];
}

export interface ScoreWindow {
  start: string; // ISO UTC
  end: string;
  avgScore: number;
}

export interface ScopeResult {
  score: number;
  components: ComponentScores;
  /** weights actually used after normalization/renormalization */
  weights: ScopeWeights;
  confidence: ConfidenceResult;
  hazards: HazardChip[];
  capApplied: CapApplied | null;
  bestWindows: ScoreWindow[];
  explanation: string;
  engineVersion: string;
}

export type Bundle = SpotForecastBundle;
