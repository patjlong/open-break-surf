import type { HourlyForecast } from "@/types/forecast";
import { angleBetween, mToFt, msToKt } from "@/lib/utils/units";

export type AlertMode = "beginner" | "improver" | "performance" | "custom";
export type WindBand = "offshore" | "onshore" | "crossshore" | "glassy";
export interface AlertThresholds {
  minWaveFt: number | null;
  maxWaveFt: number | null;
  minPeriodS: number | null;
  maxWindKt: number | null;
  windDirs: string[];
}
export interface CustomThresholdRow {
  min_wave_ft: number | string | null;
  max_wave_ft: number | string | null;
  min_period_s: number | string | null;
  max_wind_kt: number | string | null;
  wind_dirs: string[] | null;
}

/** Product preset mapping. An empty windDirs array means any direction. */
export const ALERT_PRESETS: Record<Exclude<AlertMode, "custom">, AlertThresholds> = {
  beginner: { minWaveFt: 1, maxWaveFt: 3, minPeriodS: null, maxWindKt: 10, windDirs: [] },
  improver: { minWaveFt: 2, maxWaveFt: 5, minPeriodS: null, maxWindKt: 12, windDirs: [] },
  performance: { minWaveFt: 3, maxWaveFt: null, minPeriodS: 8, maxWindKt: null, windDirs: ["offshore"] },
};

function numeric(value: number | string | null): number | null {
  if (value === null) return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function thresholdsFor(mode: AlertMode, row: CustomThresholdRow): AlertThresholds {
  if (mode !== "custom") return ALERT_PRESETS[mode];
  return {
    minWaveFt: numeric(row.min_wave_ft),
    maxWaveFt: numeric(row.max_wave_ft),
    minPeriodS: numeric(row.min_period_s),
    maxWindKt: numeric(row.max_wind_kt),
    windDirs: row.wind_dirs ?? [],
  };
}

export function windBands(hour: HourlyForecast, facingDeg: number): WindBand[] {
  if (hour.windSpeedMs === null) return [];
  const bands: WindBand[] = [];
  if (msToKt(hour.windSpeedMs) <= 3) bands.push("glassy");
  if (hour.windDirectionDeg === null) return bands;
  const offshoreAngle = angleBetween(hour.windDirectionDeg, (facingDeg + 180) % 360);
  if (offshoreAngle <= 45) bands.push("offshore");
  else if (offshoreAngle >= 135) bands.push("onshore");
  else bands.push("crossshore");
  return bands;
}

export interface HourMatch { waveFt: number; periodS: number | null; windKt: number; windBands: WindBand[] }

export function matchForecastHour(hour: HourlyForecast, facingDeg: number, thresholds: AlertThresholds): HourMatch | null {
  if (hour.waveHeightM === null || hour.windSpeedMs === null) return null;
  const waveFt = mToFt(hour.waveHeightM);
  const windKt = msToKt(hour.windSpeedMs);
  const bands = windBands(hour, facingDeg);
  if (thresholds.minWaveFt !== null && waveFt < thresholds.minWaveFt) return null;
  if (thresholds.maxWaveFt !== null && waveFt > thresholds.maxWaveFt) return null;
  if (thresholds.minPeriodS !== null && (hour.wavePeriodS === null || hour.wavePeriodS < thresholds.minPeriodS)) return null;
  if (thresholds.maxWindKt !== null && windKt > thresholds.maxWindKt) return null;
  if (thresholds.windDirs.length > 0 && !thresholds.windDirs.some((band) => bands.includes(band as WindBand))) return null;
  return { waveFt, periodS: hour.wavePeriodS, windKt, windBands: bands };
}