import type { ScopeResult } from "@/lib/scope/types";
import type { SpotForecastBundle } from "@/types/forecast";

export type WebcamEmbedType = "iframe" | "youtube" | "hls" | "image" | "link";

export interface TvWebcam {
  id: string;
  name: string;
  provider: string;
  embedType: WebcamEmbedType;
  embedUrl: string | null;
  sourcePageUrl: string;
  attribution: string;
  sortOrder: number;
}

export interface TvSpotSlide {
  bundle: SpotForecastBundle;
  scope: ScopeResult;
  observedAt: string;
}
