import { NextResponse } from "next/server";
import { getSpotBundle } from "@/lib/forecast/bundle";

const CACHE = "public, s-maxage=120, stale-while-revalidate=600";
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return NextResponse.json(await getSpotBundle(slug), { headers: { "Cache-Control": CACHE } });
}

