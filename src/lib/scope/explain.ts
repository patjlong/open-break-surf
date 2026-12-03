/**
 * Plain-English explanation, template-assembled at runtime (never an LLM call).
 * String tables get enriched from curated local-llama winners; keep every
 * template grammatical under substitution.
 */
import type { HourlyForecast, Tides } from "@/types/forecast";
import { angleBetween, degToCompass, mToFt, msToKt } from "@/lib/utils/units";
import { combinedSwellHeightM, isTideRising, tideHeightAt } from "./components";
import type { CapApplied, ScoreWindow, SpotConfig } from "./types";

export function describeHeight(heightM: number | null): string {
  if (heightM === null) return "unknown size";
  const ft = mToFt(heightM);
  if (ft < 1) return "flat to ankle-high";
  if (ft < 2) return "knee-high";
  if (ft < 3) return "waist-high";
  if (ft < 4) return "chest-high";
  if (ft < 5.5) return "head-high";
  if (ft < 8) return "overhead";
  return "well overhead";
}

export function describeWind(hour: HourlyForecast, spot: SpotConfig): string {
  if (hour.windSpeedMs === null) return "wind unknown";
  const kt = msToKt(hour.windSpeedMs);
  if (kt < 4) return "glassy conditions";
  const dir = hour.windDirectionDeg;
  if (dir === null) return `${Math.round(kt)} kt of wind`;
  const offshoreFrom = (spot.facingDeg + 180) % 360;
  const rel = angleBetween(dir, offshoreFrom); // 0 offshore, 180 onshore
  const label = rel <= 45 ? "offshore" : rel <= 135 ? "cross-shore" : "onshore";
  const strength = kt < 8 ? "light" : kt < 15 ? "moderate" : "strong";
  return `${strength} ${label} wind (${degToCompass(dir)} ${Math.round(kt)} kt)`;
}

export function describeTide(tides: Tides | null, spot: SpotConfig, at: Date): string {
  if (!tides) return "tide unknown";
  const h = tideHeightAt(tides, at);
  if (h === null) return "tide unknown";
  const rising = isTideRising(tides, at);
  const phase = rising === null ? "" : rising ? " and rising" : " and dropping";
  const inIdeal = h >= spot.idealTideMinFt && h <= spot.idealTideMaxFt;
  const fit = inIdeal ? " - right in this spot's window" : "";
  return `tide ${h.toFixed(1)} ft${phase}${fit}`;
}

function windowPhrase(windows: ScoreWindow[]): string {
  if (windows.length === 0) return "";
  const w = windows[0];
  const dayKey = (iso: string) =>
    new Date(iso).toLocaleDateString("en-US", { timeZone: "America/New_York" });
  const fmtTime = (iso: string) =>
    new Date(iso).toLocaleTimeString("en-US", {
      hour: "numeric",
      timeZone: "America/New_York",
    });
  const fmtDateTime = (iso: string) =>
    new Date(iso).toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      hour: "numeric",
      timeZone: "America/New_York",
    });
  if (dayKey(w.start) !== dayKey(w.end)) {
    return ` Best window ${fmtDateTime(w.start)}-${fmtDateTime(w.end)} ET.`;
  }
  return ` Best window ${fmtTime(w.start)}-${fmtTime(w.end)} ET.`;
}

export function buildExplanation(args: {
  hour: HourlyForecast;
  tides: Tides | null;
  spot: SpotConfig;
  at: Date;
  cap: CapApplied | null;
  bestWindows: ScoreWindow[];
}): string {
  const { hour, tides, spot, at, cap, bestWindows } = args;
  const height = describeHeight(combinedSwellHeightM(hour));
  const period = hour.swellPrimary.periodS ?? hour.wavePeriodS;
  const dir = hour.swellPrimary.directionDeg ?? hour.waveDirectionDeg;
  const swellBit =
    period !== null && dir !== null
      ? `${height} ${Math.round(period)}s ${degToCompass(dir)} swell`
      : `${height} surf`;

  let text = `${swellBit}, ${describeWind(hour, spot)}; ${describeTide(tides, spot, at)}.`;
  text += windowPhrase(bestWindows);
  if (cap) text += ` ${cap.reason}`;
  return text;
}
