"use client";

import { Camera, ExternalLink } from "lucide-react";
import { useState, useSyncExternalStore } from "react";

import type { TvWebcam } from "./types";

function youtubeEmbedUrl(url: string): string {
  try {
    const parsed = new URL(url);
    if (parsed.hostname === "youtu.be") {
      return `https://www.youtube-nocookie.com/embed/${parsed.pathname.slice(1)}?autoplay=1&mute=1&controls=0`;
    }
    const videoId = parsed.searchParams.get("v");
    if (videoId) {
      return `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&mute=1&controls=0`;
    }
  } catch {
    return url;
  }
  return url;
}

function UnavailableCamera() {
  return (
    <div className="flex h-full items-center justify-center bg-card text-center">
      <div className="max-w-xl px-8">
        <Camera aria-hidden="true" className="mx-auto size-16 text-primary" />
        <p className="mt-6 text-[clamp(1.4rem,3vw,3rem)] font-semibold text-foreground">Live image unavailable on this display</p>
        <p className="mt-3 text-[clamp(0.85rem,1.2vw,1rem)] text-muted-foreground">Conditions continue while the camera source is checked.</p>
      </div>
    </div>
  );
}

function nativeHlsSupport(): boolean {
  const probe = document.createElement("video");
  return Boolean(probe.canPlayType("application/vnd.apple.mpegurl"));
}

function subscribeToHlsSupport(): () => void {
  return () => undefined;
}

function HlsVideo({ webcam }: { webcam: TvWebcam }) {
  const supported = useSyncExternalStore(subscribeToHlsSupport, nativeHlsSupport, () => false);
  const [failed, setFailed] = useState(false);

  if (!supported || failed) return <UnavailableCamera />;
  return (
    <video
      className="h-full w-full bg-card object-cover"
      src={webcam.embedUrl ?? undefined}
      autoPlay
      muted
      playsInline
      aria-label={`${webcam.name} live camera`}
      onError={() => setFailed(true)}
    />
  );
}

function CameraMedia({ webcam }: { webcam: TvWebcam }) {
  if (!webcam.embedUrl || webcam.embedType === "link") return <UnavailableCamera />;

  if (webcam.embedType === "hls") return <HlsVideo webcam={webcam} />;

  if (webcam.embedType === "image") {
    return (
      // Camera URLs are admin-approved public sources and cannot use a fixed image host allowlist.
      // eslint-disable-next-line @next/next/no-img-element
      <img className="h-full w-full bg-card object-cover" src={webcam.embedUrl} alt={`${webcam.name} current view`} />
    );
  }

  const source = webcam.embedType === "youtube" ? youtubeEmbedUrl(webcam.embedUrl) : webcam.embedUrl;
  return (
    <iframe
      className="h-full w-full border-0 bg-card"
      src={source}
      title={`${webcam.name} live camera`}
      allow="autoplay; encrypted-media; picture-in-picture"
      referrerPolicy="strict-origin-when-cross-origin"
    />
  );
}

export function WebcamFrame({ webcam }: { webcam: TvWebcam }) {
  return (
    <article className="flex h-full min-h-0 flex-col" aria-labelledby={`cam-${webcam.id}`}>
      <header className="flex items-end justify-between gap-6 border-b border-border pb-[clamp(0.8rem,1.8vw,1.5rem)]">
        <div>
          <p className="font-mono text-[clamp(0.65rem,0.9vw,0.82rem)] font-semibold tracking-[0.19em] text-primary uppercase">Live camera</p>
          <h1 id={`cam-${webcam.id}`} className="mt-1 text-[clamp(2rem,4.5vw,4.75rem)] leading-none font-semibold tracking-[-0.05em] text-foreground">{webcam.name}</h1>
        </div>
        <p className="hidden font-mono text-xs tracking-[0.12em] text-muted-foreground uppercase md:block">Provider: {webcam.provider}</p>
      </header>

      <div className="relative my-[clamp(1rem,2vw,2rem)] min-h-0 flex-1 overflow-hidden rounded-xl border border-border bg-card">
        <CameraMedia webcam={webcam} />
        <div className="absolute inset-x-0 bottom-0 bg-background/95 px-[clamp(1rem,2vw,2rem)] py-3 backdrop-blur-sm">
          <p className="text-[clamp(0.8rem,1.1vw,1.05rem)] font-semibold text-foreground">{webcam.attribution}</p>
        </div>
      </div>

      <footer className="flex items-center justify-between gap-4 font-mono text-[clamp(0.58rem,0.8vw,0.72rem)] text-muted-foreground">
        <span>Camera credit remains visible for every camera segment.</span>
        <a className="inline-flex items-center gap-2 text-primary underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring" href={webcam.sourcePageUrl} target="_blank" rel="noreferrer">
          Source page <ExternalLink aria-hidden="true" className="size-[1em]" />
        </a>
      </footer>
    </article>
  );
}
