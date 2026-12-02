import { NextResponse } from "next/server";
import { getAllBundlesPublic } from "@/lib/forecast/bundle";

const CACHE = "public, s-maxage=120, stale-while-revalidate=600";
export async function GET() {
  return NextResponse.json(await getAllBundlesPublic(), { headers: { "Cache-Control": CACHE } });
}

