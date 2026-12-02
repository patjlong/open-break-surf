import { AlertTriangle, Waves } from "lucide-react";

import { getSpot } from "@/config/spots";
import type { HazardChip } from "@/lib/scope/types";
import type { Provenance } from "@/types/forecast";

import { ScopeScore } from "./scope-score";
import type { TvSpotSlide } from "./types";
import {
  celsiusToFahrenheit,
  degreesToCompass,
  formatPeriod,
  formatSourceTime,
  formatTideState,
  latestProvenance,
  metersPerSecondToKnots,
  metersToFeet,
  nearestHour,
} from "./units";

const CONDITION_THRESHOLDS = [
  { minimum: 80, label: "Prime" },
  { minimum: 65, label: "Good" },
  { minimum: 45, label: "Fair" },
  { minimum: 25, label: "Marginal" },
  { minimum: 0, label: "Poor" },
] as const;

function conditionLabel(score: number, hasForecast: boolean): string {
  if (!hasForecast) return "Waiting";
  return CONDITION_THRESHOLDS.find((item) => score >= item.minimum)?.label ?? "Poor";
}

function severityClass(severity: HazardChip["severity"]): string {
  if (severity === "danger") return "border-destructive/60 bg-destructive/10 text-destructive";
  if (severity === "caution") return "border-border bg-secondary text-foreground";
  return "border-primary/70 bg-primary/10 text-primary";
}

function SourceNote({ item, label }: { item: Provenance | null; label: string }) {
  return (
    <p className="min-w-0 truncate font-mono text-[clamp(0.58rem,0.8vw,0.72rem)] leading-5 text-muted-foreground">
      <span className="text-foreground">{label}:</span>{" "}
      {item ? `${item.agency}, ${formatSourceTime(item.fetchedAt)} (${item.staleness})` : "source pending"}
    </p>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-l border-border pl-[clamp(0.75rem,1.6vw,1.5rem)]">
      <dt className="font-mono text-[clamp(0.58rem,0.85vw,0.78rem)] font-semibold tracking-[0.15em] text-muted-foreground uppercase">{label}</dt>
      <dd className="mt-1 whitespace-nowrap text-[clamp(1.35rem,3vw,3rem)] leading-none font-semibold tracking-[-0.04em] text-foreground">{value}</dd>
    </div>
  );
}

export function ConditionsPanel({ slide }: { slide: TvSpotSlide }) {
  const { bundle, scope, observedAt } = slide;
  const at = new Date(observedAt);
  const hour = nearestHour(bundle.hourly, at);
  const spot = getSpot(bundle.spotSlug);
  const spotName = spot?.name ?? bundle.spotSlug.replaceAll("-", " ");
  const period = hour?.swellPrimary.periodS ?? hour?.wavePeriodS ?? null;
  const swellDirection = hour?.swellPrimary.directionDeg ?? hour?.waveDirectionDeg ?? null;
  const hasForecast = hour !== null;

  return (
    <article className="relative flex h-full min-h-0 flex-col" aria-labelledby={`tv-${bundle.spotSlug}`}>
      <header className="flex items-start justify-between gap-6 border-b border-border pb-[clamp(0.8rem,1.8vw,1.5rem)]">
        <div>
          <p className="font-mono text-[clamp(0.65rem,0.9vw,0.82rem)] font-semibold tracking-[0.19em] text-primary uppercase">Virginia Beach, VA</p>
          <h1 id={`tv-${bundle.spotSlug}`} className="mt-1 text-[clamp(2rem,5vw,5.25rem)] leading-[0.92] font-semibold tracking-[-0.055em] text-foreground capitalize">{spotName}</h1>
        </div>
        <div className="hidden items-center gap-2 rounded-full border border-border bg-card px-4 py-2 font-mono text-xs font-semibold tracking-[0.12em] text-muted-foreground uppercase sm:flex">
          <span className={`size-2 rounded-full ${hasForecast ? "bg-primary" : "bg-muted-foreground"}`} />
          {hasForecast ? "Public forecast" : "Waiting for first forecast"}
        </div>
      </header>

      <div className="grid min-h-0 flex-1 gap-[clamp(1rem,3vw,3rem)] py-[clamp(1.2rem,3vw,3rem)] lg:grid-cols-[minmax(0,1.12fr)_minmax(28rem,0.88fr)] lg:items-center">
        <ScopeScore score={scope.score} condition={conditionLabel(scope.score, hasForecast)} hasForecast={hasForecast} confidence={scope.confidence.level} />
        <div className="min-w-0">
          <dl className="grid grid-cols-2 gap-x-[clamp(0.8rem,2vw,2rem)] gap-y-[clamp(1rem,2.7vw,2.6rem)]">
            <Metric label="Combined waves" value={metersToFeet(hour?.waveHeightM ?? null)} />
            <Metric label="Primary swell" value={`${formatPeriod(period)} ${degreesToCompass(swellDirection)}`} />
            <Metric label="Wind" value={`${metersPerSecondToKnots(hour?.windSpeedMs ?? null)} ${degreesToCompass(hour?.windDirectionDeg ?? null)}`} />
            <Metric label="Tide" value={formatTideState(bundle.tides, at)} />
            <Metric label="Water" value={celsiusToFahrenheit(bundle.waterTempC)} />
            <Metric label="Updated" value={formatSourceTime(bundle.generatedAt)} />
          </dl>
          <div className="mt-[clamp(1rem,2.5vw,2.5rem)] min-h-9">
            {scope.hazards.length > 0 ? (
              <div className="flex flex-wrap gap-2" aria-label="Active hazards">
                {scope.hazards.map((hazard) => (
                  <div key={hazard.id} className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[clamp(0.72rem,1vw,0.9rem)] font-semibold ${severityClass(hazard.severity)}`}>
                    <AlertTriangle aria-hidden="true" className="size-[1em]" />{hazard.event}
                  </div>
                ))}
              </div>
            ) : (
              <p className="font-mono text-[clamp(0.65rem,0.9vw,0.78rem)] tracking-[0.1em] text-muted-foreground uppercase">No active forecast hazard chips</p>
            )}
          </div>
        </div>
      </div>

      <footer className="grid gap-x-6 border-t border-border pt-3 sm:grid-cols-2 xl:grid-cols-5" aria-label="Condition source freshness">
        <SourceNote item={latestProvenance(bundle.provenance, "wave")} label="Waves" />
        <SourceNote item={latestProvenance(bundle.provenance, "wind")} label="Wind" />
        <SourceNote item={latestProvenance(bundle.provenance, "tides")} label="Tide" />
        <SourceNote item={latestProvenance(bundle.provenance, "waterTemp")} label="Water" />
        <SourceNote item={latestProvenance(bundle.provenance, "hazards")} label="Hazards" />
      </footer>
      <Waves aria-hidden="true" className="pointer-events-none absolute -right-10 top-1/2 hidden size-56 -translate-y-1/2 text-primary opacity-[0.035] xl:block" />
    </article>
  );
}
