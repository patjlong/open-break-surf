import type { DejaVuCurrent, DejaVuMatch, SessionBundleSummary, SessionRow } from "./types";

interface SimilarityFeatures {
  waveHeightM: number | null;
  periodS: number | null;
  swellDirectionDeg: number | null;
  windSpeedMs: number | null;
  relativeWindDeg: number | null;
  tideHeightFt: number | null;
  scopeSwell: number | null;
  scopeWind: number | null;
  scopeTide: number | null;
}

interface FeatureDefinition { key: keyof SimilarityFeatures; scale: number; weight: number; angular?: boolean }
const FEATURES: FeatureDefinition[] = [
  { key: "waveHeightM", scale: 3, weight: 0.22 },
  { key: "periodS", scale: 10, weight: 0.14 },
  { key: "swellDirectionDeg", scale: 180, weight: 0.1, angular: true },
  { key: "windSpeedMs", scale: 15, weight: 0.1 },
  { key: "relativeWindDeg", scale: 180, weight: 0.12, angular: true },
  { key: "tideHeightFt", scale: 6, weight: 0.1 },
  { key: "scopeSwell", scale: 100, weight: 0.08 },
  { key: "scopeWind", scale: 100, weight: 0.08 },
  { key: "scopeTide", scale: 100, weight: 0.06 },
];

function finite(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function angularDistance(a: number, b: number): number {
  const difference = Math.abs(((a - b) % 360 + 360) % 360);
  return Math.min(difference, 360 - difference);
}

function relativeWind(windDirection: number | null, swellDirection: number | null): number | null {
  return windDirection === null || swellDirection === null ? null : angularDistance(windDirection, swellDirection);
}

function summaryFromCurrent(current: DejaVuCurrent): SessionBundleSummary {
  if (!("hourly" in current.bundle)) return current.bundle;
  const bundle = current.bundle;
  const generatedMs = new Date(bundle.generatedAt).getTime();
  const hour = bundle.hourly.reduce<(typeof bundle.hourly)[number] | null>((nearest, candidate) => {
    if (!nearest || !Number.isFinite(generatedMs)) return nearest ?? candidate;
    return Math.abs(new Date(candidate.time).getTime() - generatedMs) < Math.abs(new Date(nearest.time).getTime() - generatedMs)
      ? candidate : nearest;
  }, null);
  let tideHeightFt: number | null = null;
  if (bundle.tides?.curve.length) {
    const point = bundle.tides.curve.reduce((nearest, candidate) =>
      Math.abs(new Date(candidate.time).getTime() - generatedMs) < Math.abs(new Date(nearest.time).getTime() - generatedMs)
        ? candidate : nearest);
    tideHeightFt = finite(point.heightFt);
  }
  return { hour, tideState: { nearestPoint: { heightFt: tideHeightFt } } };
}

function extractFeatures(bundle: SessionBundleSummary, scope: DejaVuCurrent["scope"] | null | undefined): SimilarityFeatures {
  const hour = bundle.hour;
  const swellDirectionDeg = finite(hour?.waveDirectionDeg ?? hour?.swellPrimary?.directionDeg);
  return {
    waveHeightM: finite(hour?.waveHeightM ?? hour?.swellPrimary?.heightM),
    periodS: finite(hour?.wavePeriodS ?? hour?.swellPrimary?.periodS),
    swellDirectionDeg,
    windSpeedMs: finite(hour?.windSpeedMs),
    relativeWindDeg: relativeWind(finite(hour?.windDirectionDeg), swellDirectionDeg),
    tideHeightFt: finite(bundle.tideState?.nearestPoint?.heightFt),
    scopeSwell: finite(scope?.components?.swell),
    scopeWind: finite(scope?.components?.wind),
    scopeTide: finite(scope?.components?.tide),
  };
}

const TOTAL_FEATURE_WEIGHT = FEATURES.reduce((sum, feature) => sum + feature.weight, 0);

export function calculateSimilarity(
  current: SimilarityFeatures,
  past: SimilarityFeatures,
  /**
   * Minimum share of total feature weight that must be present in BOTH
   * sessions. User-facing Deja Vu keeps the 0.5 evidence floor; low-dimension
   * internal reuse (gear feedback) passes 0 to opt out.
   */
  minCoverage = 0.5,
): number | null {
  let weightedSquaredDistance = 0;
  let usedWeight = 0;
  for (const feature of FEATURES) {
    const currentValue = current[feature.key];
    const pastValue = past[feature.key];
    if (currentValue === null || pastValue === null) continue;
    const rawDistance = feature.angular ? angularDistance(currentValue, pastValue) : Math.abs(currentValue - pastValue);
    const normalized = Math.min(1, rawDistance / feature.scale);
    weightedSquaredDistance += feature.weight * normalized * normalized;
    usedWeight += feature.weight;
  }
  if (usedWeight === 0) return null;
  // Coverage guard: a sparse snapshot (e.g. hour: null) matching on one or two
  // features must not outrank a rich match. Below half the total feature
  // weight there is too little shared evidence to claim "a day like this";
  // above it, similarity is mildly discounted toward the evidence available.
  const coverage = usedWeight / TOTAL_FEATURE_WEIGHT;
  if (coverage < minCoverage) return null;
  const raw = 1 - Math.sqrt(weightedSquaredDistance / usedWeight);
  const discount = minCoverage > 0 ? 0.7 + 0.3 * coverage : 1;
  return Math.max(0, Math.min(1, raw * discount));
}

function windLabel(relativeDirection: number | null): string | null {
  if (relativeDirection === null) return null;
  if (relativeDirection >= 135) return "offshore wind";
  if (relativeDirection <= 45) return "onshore wind";
  return "cross-shore wind";
}

function whySimilar(current: SimilarityFeatures, past: SimilarityFeatures): string {
  const phrases: string[] = [];
  if (current.waveHeightM !== null && past.waveHeightM !== null) {
    const differenceFt = (current.waveHeightM - past.waveHeightM) * 3.28084;
    phrases.push(Math.abs(differenceFt) < 0.35 ? "same size" : `${Math.abs(differenceFt).toFixed(1)} ft ${differenceFt > 0 ? "bigger" : "smaller"}`);
  }
  const currentWind = windLabel(current.relativeWindDeg);
  if (currentWind && currentWind === windLabel(past.relativeWindDeg)) phrases.push(`same ${currentWind}`);
  if (current.periodS !== null && past.periodS !== null && Math.abs(current.periodS - past.periodS) <= 1) phrases.push("similar period");
  if (current.tideHeightFt !== null && past.tideHeightFt !== null) {
    const difference = current.tideHeightFt - past.tideHeightFt;
    phrases.push(Math.abs(difference) < 0.15 ? "same tide" : `${Math.abs(difference).toFixed(1)} ft ${difference > 0 ? "more" : "less"} tide`);
  }
  return (phrases.length ? phrases : ["similar overall conditions"]).slice(0, 3).join(", ");
}

export function findSimilarSessions(current: DejaVuCurrent, past: SessionRow[]): DejaVuMatch[] {
  const currentFeatures = extractFeatures(summaryFromCurrent(current), current.scope);
  return past.flatMap((session): DejaVuMatch[] => {
    const snapshot = session.conditions_snapshot;
    if (!snapshot?.bundleSummary) return [];
    const pastFeatures = extractFeatures(snapshot.bundleSummary, snapshot.scope);
    const similarity = calculateSimilarity(currentFeatures, pastFeatures);
    if (similarity === null) return [];
    return [{ session, sessionId: session.id, similarity: Math.round(similarity * 1_000) / 1_000,
      waveQuality: finite(session.wave_quality), whySimilar: whySimilar(currentFeatures, pastFeatures) }];
  }).sort((a, b) => b.similarity - a.similarity).slice(0, 3);
}

export function similarityForGearConditions(waveHeightM: number | null, periodS: number | null, session: SessionRow): number | null {
  const summary = session.conditions_snapshot?.bundleSummary;
  if (!summary) return null;
  const current: SimilarityFeatures = { waveHeightM, periodS, swellDirectionDeg: null, windSpeedMs: null,
    relativeWindDeg: null, tideHeightFt: null, scopeSwell: null, scopeWind: null, scopeTide: null };
  return calculateSimilarity(current, extractFeatures(summary, session.conditions_snapshot?.scope), 0);
}

