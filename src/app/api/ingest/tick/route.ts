import { NextResponse } from "next/server";
import { runIngestTick } from "@/lib/ingest/orchestrator";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    return NextResponse.json(await runIngestTick(createAdminClient()));
  } catch (error) {
    return NextResponse.json({ locked: false, refreshed: [], skipped: [], errors: { tick: error instanceof Error ? error.message : "Unknown error" } });
  }
}

