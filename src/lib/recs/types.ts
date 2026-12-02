import type { ScopeResult } from "@/lib/scope/types";
import type { HourlyForecast, SpotForecastBundle } from "@/types/forecast";

export type BoardType = "shortboard" | "fish" | "funboard" | "longboard" | "groveler" | "gun" | "soft-top";
export type AccessoryType = "boots" | "gloves" | "hood";

export interface QuiverItemRow {
  id: string;
  user_id?: string | null;
  kind: "board" | "wetsuit" | "accessory";
  label: string;
  board_type?: BoardType | null;
  length_in?: number | null;
  volume_l?: number | null;
  wetsuit_thickness_mm?: string | null;
  accessory_type?: AccessoryType | null;
  size?: string | null;
  notes?: string | null;
  is_active?: boolean | null;
  created_at?: string | null;
}

export interface SessionBundleSummary {
  spotSlug?: string | null;
  generatedAt?: string | null;
  scoredAt?: string | null;
  hour?: Partial<HourlyForecast> | null;
  tideState?: { nearestPoint?: { time?: string | null; heightFt?: number | null } | null } | null;
}

export interface SessionConditionsSnapshot {
  bundleSummary?: SessionBundleSummary | null;
  scope?: Partial<ScopeResult> | null;
}

export interface SessionRow {
  id: string;
  user_id?: string | null;
  spot_id?: string | null;
  started_at?: string | null;
  duration_min?: number | null;
  wave_quality?: number | null;
  crowd?: number | null;
  board_id?: string | null;
  rec_followed?: boolean | null;
  rec_accurate?: number | null;
  notes?: string | null;
  conditions_snapshot?: SessionConditionsSnapshot | null;
  created_at?: string | null;
}

export interface DejaVuCurrent {
  bundle: SpotForecastBundle | SessionBundleSummary;
  scope: ScopeResult | Partial<ScopeResult>;
}

export interface DejaVuMatch {
  session: SessionRow;
  sessionId: string;
  similarity: number;
  waveQuality: number | null;
  whySimilar: string;
}

export interface GearConditions {
  waveHeightM?: number | null;
  periodS?: number | null;
  waterTempC?: number | null;
  airTempC?: number | null;
}

export type GearConfidence = "high" | "medium" | "low";
export interface BoardRecommendation { item: QuiverItemRow | null; recommendedType: BoardType | null; isCompromise: boolean; reason: string }
export interface WetsuitRecommendation { item: QuiverItemRow | null; recommendation: string | null; isCompromise: boolean; reason: string }
export interface AccessoryRecommendation { type: AccessoryType; item: QuiverItemRow | null; reason: string }
export interface GearRec {
  board: BoardRecommendation;
  wetsuit: WetsuitRecommendation;
  accessories: AccessoryRecommendation[];
  confidence: GearConfidence;
  reasons: string[];
}
