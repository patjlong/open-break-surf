import { NextResponse } from "next/server";
import { SOURCE_IDS, sourceStaleness } from "@/lib/ingest/cadence";
import { createClient } from "@/lib/supabase/server";
import type { SourceId } from "@/types/forecast";

export async function GET() {
  const now = new Date();
  try {
    const client = await createClient();
    const result = await client.from("forecast_cache").select("source,fetched_at,status").order("fetched_at", { ascending: false });
    const rows = (result.data ?? []) as Array<{ source: SourceId; fetched_at: string; status: string }>;
    const sources = Object.fromEntries(SOURCE_IDS.map((source) => {
      const row = rows.find((item) => item.source === source);
      return [source, row ? { fetchedAt: row.fetched_at, ageSeconds: Math.max(0, Math.round((now.getTime() - new Date(row.fetched_at).getTime()) / 1000)), staleness: sourceStaleness(source, row.fetched_at, now), status: row.status } : { fetchedAt: null, ageSeconds: null, staleness: "stale", status: "missing" }];
    }));
    return NextResponse.json({ ok: !Object.values(sources).some((item) => item.status === "error"), checkedAt: now.toISOString(), sources });
  } catch {
    return NextResponse.json({ ok: false, checkedAt: now.toISOString(), sources: Object.fromEntries(SOURCE_IDS.map((source) => [source, { fetchedAt: null, ageSeconds: null, staleness: "stale", status: "unavailable" }])) });
  }
}

