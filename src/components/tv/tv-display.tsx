"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { z } from "zod";

import { SPOTS } from "@/config/spots";
import { scoreSpot } from "@/lib/scope/engine";
import { ANON_USER } from "@/lib/scope/types";
import type { SpotForecastBundle } from "@/types/forecast";

import { BottomTicker } from "./bottom-ticker";
import { ConditionsPanel } from "./conditions-panel";
import type { TvSpotSlide, TvWebcam } from "./types";
import { formatSourceTime } from "./units";
import { WebcamFrame } from "./webcam-frame";

const SPOT_DURATION_MS = 12_000;
const FADE_DURATION_MS = 650;
const REFRESH_BASE_MS = 5 * 60 * 1000;
const REFRESH_JITTER_MS = 60 * 1000;

const bundleArraySchema = z.array(
  z.custom<SpotForecastBundle>(
    (value) => {
      if (!value || typeof value !== "object") return false;
      const bundle = value as Partial<SpotForecastBundle>;
      return (
        typeof bundle.spotSlug === "string" &&
        typeof bundle.generatedAt === "string" &&
        Array.isArray(bundle.hourly) &&
        Array.isArray(bundle.hazards) &&
        Array.isArray(bundle.provenance) &&
        Array.isArray(bundle.degraded)
      );
    },
    { message: "Invalid TV forecast bundle" },
  ),
);

type Segment =
  | { key: string; kind: "spot"; slide: TvSpotSlide }
  | { key: string; kind: "webcam"; webcam: TvWebcam };

function interleaveSegments(slides: TvSpotSlide[], webcams: TvWebcam[]): Segment[] {
  const segments: Segment[] = [];
  slides.forEach((slide, index) => {
    segments.push({ key: `spot-${slide.bundle.spotSlug}`, kind: "spot", slide });
    const webcam = webcams[index];
    if (webcam) segments.push({ key: `webcam-${webcam.id}`, kind: "webcam", webcam });
  });
  webcams.slice(slides.length).forEach((webcam) => {
    segments.push({ key: `webcam-${webcam.id}`, kind: "webcam", webcam });
  });
  return segments;
}

function scoreBundles(bundles: SpotForecastBundle[], at: Date): TvSpotSlide[] {
  return SPOTS.map((spot) => {
    const bundle = bundles.find((item) => item.spotSlug === spot.slug);
    if (!bundle) return null;
    return {
      bundle,
      scope: scoreSpot(bundle, spot, ANON_USER, at),
      observedAt: at.toISOString(),
    };
  }).filter((slide): slide is TvSpotSlide => slide !== null);
}

function updateTone(value: string, nowMs: number, refreshFailed: boolean): string {
  if (refreshFailed) return "text-destructive";
  const age = nowMs - new Date(value).getTime();
  if (!Number.isFinite(age) || age >= 2 * 60 * 60 * 1_000) return "text-destructive";
  if (age >= 60 * 60 * 1_000) return "text-muted-foreground";
  return "text-primary";
}
export function TvDisplay({ initialSlides, webcams }: { initialSlides: TvSpotSlide[]; webcams: TvWebcam[] }) {
  const [slides, setSlides] = useState(initialSlides);
  const [segmentIndex, setSegmentIndex] = useState(0);
  const [visible, setVisible] = useState(true);
  const [lastGoodUpdate, setLastGoodUpdate] = useState(
    initialSlides[0]?.bundle.generatedAt ?? initialSlides[0]?.observedAt ?? new Date(0).toISOString(),
  );
  const [refreshFailed, setRefreshFailed] = useState(false);
  const [nowMs, setNowMs] = useState(0);
  const fadeTimeoutRef = useRef<number | null>(null);
  const segments = useMemo(() => interleaveSegments(slides, webcams), [slides, webcams]);

  useEffect(() => {
    const updateClock = () => setNowMs(Date.now());
    updateClock();
    const interval = window.setInterval(updateClock, 60_000);
    return () => window.clearInterval(interval);
  }, []);
  useEffect(() => {
    if (segments.length <= 1) return;
    const interval = window.setInterval(() => {
      setVisible(false);
      fadeTimeoutRef.current = window.setTimeout(() => {
        setSegmentIndex((current) => (current + 1) % segments.length);
        setVisible(true);
      }, FADE_DURATION_MS);
    }, SPOT_DURATION_MS);
    return () => {
      window.clearInterval(interval);
      if (fadeTimeoutRef.current !== null) window.clearTimeout(fadeTimeoutRef.current);
    };
  }, [segments.length]);

  useEffect(() => {
    let timeout: number | null = null;
    let cancelled = false;

    const schedule = () => {
      const delay = REFRESH_BASE_MS + Math.random() * REFRESH_JITTER_MS;
      timeout = window.setTimeout(async () => {
        try {
          const response = await fetch("/api/tv/bundle");
          if (!response.ok) throw new Error("TV bundle refresh failed");
          const parsed = bundleArraySchema.parse(await response.json());
          if (cancelled) return;
          const refreshedAt = new Date();
          setSlides(scoreBundles(parsed, refreshedAt));
          setLastGoodUpdate(
            parsed.reduce(
              (latest, bundle) =>
                new Date(bundle.generatedAt).getTime() > new Date(latest).getTime()
                  ? bundle.generatedAt
                  : latest,
              parsed[0]?.generatedAt ?? refreshedAt.toISOString(),
            ),
          );
          setRefreshFailed(false);
        } catch {
          if (!cancelled) setRefreshFailed(true);
        } finally {
          if (!cancelled) schedule();
        }
      }, delay);
    };

    schedule();
    return () => {
      cancelled = true;
      if (timeout !== null) window.clearTimeout(timeout);
    };
  }, []);

  const safeSegmentIndex = segmentIndex % Math.max(segments.length, 1);
  const current = segments[safeSegmentIndex] ?? segments[0];

  return (
    <main className="dark flex min-h-dvh flex-col overflow-x-hidden bg-background text-foreground [color-scheme:dark] lg:h-dvh lg:overflow-hidden">
      <div className="pointer-events-none fixed inset-0 opacity-30 [background-image:linear-gradient(rgba(94,234,212,0.025)_1px,transparent_1px),linear-gradient(90deg,rgba(94,234,212,0.025)_1px,transparent_1px)] [background-size:4rem_4rem]" />
      <div className="relative flex min-h-0 flex-1 flex-col px-[clamp(1rem,4vw,4.5rem)] py-[clamp(1rem,3vw,3.5rem)]">
        <div className="mb-2 flex min-h-5 items-center justify-end">
          <p className={`font-mono text-[0.62rem] tracking-[0.1em] uppercase ${updateTone(lastGoodUpdate, nowMs, refreshFailed)}`}>
            {refreshFailed ? "Refresh delayed - showing last good data" : "Last updated"}{" "}
            {formatSourceTime(lastGoodUpdate)}
          </p>
        </div>
        <div
          className={`relative min-h-[36rem] flex-1 transition-opacity duration-500 motion-reduce:transition-none lg:min-h-0 ${visible ? "opacity-100" : "opacity-0"}`}
          aria-live="polite"
        >
          {current?.kind === "spot" ? <ConditionsPanel slide={current.slide} /> : null}
          {current?.kind === "webcam" ? <WebcamFrame webcam={current.webcam} /> : null}
        </div>
      </div>
      <BottomTicker />
    </main>
  );
}
