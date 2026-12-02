import type { Metadata } from "next";

import { TvDisplay } from "@/components/tv/tv-display";
import type { TvSpotSlide, TvWebcam, WebcamEmbedType } from "@/components/tv/types";
import { SPOTS } from "@/config/spots";
import { getAllBundlesPublic } from "@/lib/forecast/bundle";
import { scoreSpot } from "@/lib/scope/engine";
import { ANON_USER } from "@/lib/scope/types";
import { createPublicClient } from "@/lib/supabase/public";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "TV Mode",
  description: "Public Virginia Beach surf conditions and source-attributed cameras.",
};

interface WebcamRow {
  id: string;
  name: string;
  provider: string;
  embed_type: WebcamEmbedType;
  embed_url: string | null;
  source_page_url: string;
  attribution: string;
  sort_order: number;
}

function isWebcamRow(value: unknown): value is WebcamRow {
  if (!value || typeof value !== "object") return false;
  const row = value as Partial<WebcamRow>;
  return (
    typeof row.id === "string" &&
    typeof row.name === "string" &&
    typeof row.provider === "string" &&
    ["iframe", "youtube", "hls", "image", "link"].includes(row.embed_type ?? "") &&
    (typeof row.embed_url === "string" || row.embed_url === null) &&
    typeof row.source_page_url === "string" &&
    typeof row.attribution === "string" &&
    typeof row.sort_order === "number"
  );
}

async function getActiveWebcams(): Promise<TvWebcam[]> {
  const configured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
  if (!configured) return [];

  try {
    const client = createPublicClient();
    const result = await client
      .from("webcams")
      .select("id,name,provider,embed_type,embed_url,source_page_url,attribution,sort_order")
      .eq("is_active", true)
      .order("sort_order", { ascending: true });

    return (result.data ?? []).filter(isWebcamRow).map((row) => ({
      id: row.id,
      name: row.name,
      provider: row.provider,
      embedType: row.embed_type,
      embedUrl: row.embed_url,
      sourcePageUrl: row.source_page_url,
      attribution: row.attribution,
      sortOrder: row.sort_order,
    }));
  } catch {
    return [];
  }
}

export default async function TvPage() {
  const observedAt = new Date();
  const [bundles, webcams] = await Promise.all([getAllBundlesPublic(), getActiveWebcams()]);
  const initialSlides: TvSpotSlide[] = SPOTS.map((spot) => {
    const bundle = bundles.find((item) => item.spotSlug === spot.slug);
    if (!bundle) return null;
    return {
      bundle,
      scope: scoreSpot(bundle, spot, ANON_USER, observedAt),
      observedAt: observedAt.toISOString(),
    };
  }).filter((slide): slide is TvSpotSlide => slide !== null);

  // Manual empty-cache check: build without .env.local and open /tv logged out.
  // Expected: four honest waiting states, no camera segment, and no user data.
  return <TvDisplay initialSlides={initialSlides} webcams={webcams} />;
}
