"use client";

import { useEffect, useState } from "react";

export const TICKER_LINES = [
  "Know before you go. Check conditions, hazards, and your limits.",
  "Conditions change. Recheck source freshness before paddling out.",
  "Respect the lineup, local access, and posted safety notices.",
  "Public data, plainly sourced for Virginia Beach.",
] as const;

export function BottomTicker() {
  const [lineIndex, setLineIndex] = useState(0);

  useEffect(() => {
    const interval = window.setInterval(() => {
      setLineIndex((current) => (current + 1) % TICKER_LINES.length);
    }, 7000);
    return () => window.clearInterval(interval);
  }, []);

  return (
    <footer className="shrink-0 border-t border-border bg-card/95" aria-label="Safety ticker and data attribution">
      <div className="flex min-h-12 items-center gap-4 px-[clamp(1rem,4vw,4.5rem)]">
        <span className="flex shrink-0 items-center gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element -- static brand asset, no optimization needed on an always-on screen */}
          <img src="/brand/badge.svg" alt="" aria-hidden="true" className="size-8" />
          <span className="font-mono text-[0.65rem] font-semibold tracking-[0.18em] text-primary uppercase">Open Break</span>
        </span>
        <p className="min-w-0 flex-1 truncate text-[clamp(0.72rem,1.1vw,0.95rem)] font-medium text-foreground" aria-live="polite">
          {TICKER_LINES[lineIndex]}
        </p>
        <p className="hidden shrink-0 text-right font-mono text-[clamp(0.58rem,0.72vw,0.68rem)] text-muted-foreground lg:block">
          Forecast data: NOAA (NDBC, CO-OPS, NWS) and Open-Meteo (CC BY 4.0).
        </p>
      </div>
      <p className="border-t border-border px-4 py-1 text-center font-mono text-[0.55rem] leading-4 text-muted-foreground lg:hidden">
        Forecast data: NOAA (NDBC, CO-OPS, NWS) and Open-Meteo (CC BY 4.0).
      </p>
    </footer>
  );
}
