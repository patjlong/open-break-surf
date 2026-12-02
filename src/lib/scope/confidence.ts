/**
 * Confidence: how much to trust this score. Starts at 100, subtracts for
 * stale sources, forecast horizon, and model-vs-buoy disagreement. Reasons
 * feed the provenance drawer verbatim.
 */
import type { SpotForecastBundle } from "@/types/forecast";
import type { ConfidenceResult } from "./types";

const HOUR = 60 * 60 * 1000;

function ageHours(iso: string | undefined, now: Date): number | null {
  if (!iso) return null;
  return (now.getTime() - new Date(iso).getTime()) / HOUR;
}

export function computeConfidence(
  bundle: SpotForecastBundle,
  at: Date,
  now: Date,
): ConfidenceResult {
  let pct = 100;
  const reasons: string[] = [];

  const provBy = (source: string) =>
    bundle.provenance.find((p) => p.source === source)?.fetchedAt;

  // stale buoy
  const buoyAge = ageHours(bundle.buoyObs?.time ?? provBy("ndbc"), now);
  if (buoyAge === null) {
    pct -= 10;
    reasons.push("No live buoy observation available to verify the model.");
  } else if (buoyAge > 2) {
    pct -= 10;
    reasons.push(`Buoy 44014 data is ${Math.round(buoyAge)}h old.`);
  }

  // stale model
  const modelAge = ageHours(provBy("open-meteo-marine"), now);
  if (modelAge !== null && modelAge > 3) {
    pct -= 10;
    reasons.push(`Wave model data is ${Math.round(modelAge)}h old.`);
  }

  // stale hazard feed - the one that matters most
  const nwsAge = ageHours(provBy("nws-alerts"), now);
  if (nwsAge !== null && nwsAge > 1) {
    pct -= 15;
    reasons.push("Hazard data may be stale - NWS alerts have not refreshed in over an hour.");
  }

  // horizon decay: -3 per day past 24h, floor -40
  const horizonHours = (at.getTime() - now.getTime()) / HOUR;
  if (horizonHours > 24) {
    const days = Math.floor((horizonHours - 24) / 24) + 1;
    const penalty = Math.min(40, days * 3);
    pct -= penalty;
    reasons.push(`Forecast is ${Math.round(horizonHours / 24)} days out - models drift.`);
  }

  // model vs buoy disagreement (now-time only)
  if (
    horizonHours <= 2 &&
    bundle.buoyObs?.waveHeightM != null &&
    bundle.hourly.length > 0
  ) {
    const nowHour = bundle.hourly.find(
      (h) => Math.abs(new Date(h.time).getTime() - now.getTime()) <= HOUR,
    );
    const modelH = nowHour?.waveHeightM;
    if (modelH != null && modelH > 0.2) {
      const diff = Math.abs(bundle.buoyObs.waveHeightM - modelH) / modelH;
      if (diff > 0.25) {
        pct -= 15;
        reasons.push(
          `Buoy reads ${bundle.buoyObs.waveHeightM.toFixed(1)}m but the model says ${modelH.toFixed(1)}m - trusting the buoy more.`,
        );
      }
    }
  }

  // fully degraded sources noted
  for (const src of bundle.degraded) {
    if (!reasons.some((r) => r.toLowerCase().includes(src.split("-")[0]))) {
      pct -= 5;
      reasons.push(`Source ${src} is currently degraded; showing last-good data.`);
    }
  }

  pct = Math.max(0, Math.min(100, Math.round(pct)));
  const level = pct >= 75 ? "high" : pct >= 50 ? "medium" : "low";
  return { level, pct, reasons };
}
