import { Activity } from "lucide-react";

interface ScopeScoreProps {
  score: number;
  condition: string;
  hasForecast: boolean;
  confidence: string;
}

export function ScopeScore({ score, condition, hasForecast, confidence }: ScopeScoreProps) {
  return (
    <section aria-label="Swell Scope score" className="relative min-w-0">
      <div className="flex items-center gap-3 font-mono text-[clamp(0.68rem,1vw,0.9rem)] font-semibold tracking-[0.18em] text-primary uppercase">
        <Activity aria-hidden="true" className="size-[1.15em]" />
        Swell Scope
      </div>
      <div className="mt-2 flex items-end gap-[clamp(0.8rem,2vw,2rem)]">
        <p className="font-mono text-[clamp(5.5rem,18vw,14rem)] leading-[0.75] font-semibold tracking-[-0.085em] text-foreground tabular-nums">
          {hasForecast ? score : "-"}
        </p>
        <div className="pb-[clamp(0.2rem,1.2vw,1.2rem)]">
          <p className="text-[clamp(1.4rem,3vw,3rem)] leading-none font-semibold tracking-[-0.035em] text-primary">{condition}</p>
          <p className="mt-2 font-mono text-[clamp(0.65rem,1vw,0.85rem)] tracking-[0.13em] text-muted-foreground uppercase">
            {hasForecast ? `${confidence} confidence` : "Forecast pending"}
          </p>
        </div>
      </div>
    </section>
  );
}
