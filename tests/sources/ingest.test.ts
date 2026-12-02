import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { runIngestTick, type IngestFetchers } from "@/lib/ingest/orchestrator";
import { SOURCE_IDS } from "@/lib/ingest/cadence";

interface FakeConfig { now: Date; locked?: boolean; staleSource?: string }
class Query implements PromiseLike<{ data: unknown; error: unknown }> {
  private op = "select"; private value: unknown; private filters: Array<[string, unknown]> = [];
  constructor(private db: FakeDb, private table: string) {}
  select() { return this; }
  insert(value: unknown) { this.op = "insert"; this.value = value; this.db.inserts.push({ table: this.table, value }); return this; }
  update(value: unknown) { this.op = "update"; this.value = value; this.db.updates.push({ table: this.table, value, filters: this.filters }); return this; }
  upsert(value: unknown) { this.op = "upsert"; this.value = value; this.db.upserts.push({ table: this.table, value }); return this; }
  delete() { this.op = "delete"; return this; }
  eq(column: string, value: unknown) { this.filters.push([column, value]); return this; }
  is(column: string, value: unknown) { this.filters.push([column, value]); return this; }
  gte() { return this; } lt() { return this; } neq() { return this; } in() { return this; }
  order() { return this; } limit() { return this; }
  single() { return this; } maybeSingle() { return this; }
  private result(): { data: unknown; error: unknown } {
    // Atomic lock: a concurrent tick surfaces as a unique-index conflict (23505)
    // on the ingest_runs insert, not as a pre-select hit.
    if (this.table === "ingest_runs" && this.op === "insert" && this.db.config.locked) {
      this.db.inserts.pop(); // conflicting insert stores no row
      return { data: null, error: { code: "23505", message: "duplicate key value violates unique constraint" } };
    }
    if (this.table === "ingest_runs" && this.op === "select") return { data: null, error: null };
    if (this.table === "ingest_runs" && this.op === "insert") return { data: { id: ++this.db.id }, error: null };
    if (this.table === "spots" && this.op === "select") return { data: [this.db.spot], error: null };
    if (this.table === "forecast_cache" && this.op === "select") return { data: this.db.cache, error: null };
    if (this.table === "scope_scores" && this.op === "select") return { data: { created_at: this.db.config.now.toISOString() }, error: null };
    return { data: null, error: null };
  }
  then<TResult1 = { data: unknown; error: unknown }, TResult2 = never>(
    onfulfilled?: ((value: { data: unknown; error: unknown }) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): PromiseLike<TResult1 | TResult2> { return Promise.resolve(this.result()).then(onfulfilled, onrejected); }
}
class FakeDb {
  id = 0;
  spot = { id: "spot-1", slug: "first-street-jetty", lat: 36.829, lon: -75.9663 };
  cache: Array<{ spot_id: string; source: string; payload: object; fetched_at: string; status: string }> = [];
  inserts: Array<{ table: string; value: unknown }> = []; updates: Array<{ table: string; value: unknown; filters: Array<[string, unknown]> }> = [];
  upserts: Array<{ table: string; value: unknown }> = [];
  constructor(public config: FakeConfig) {
    this.cache = SOURCE_IDS.map((source) => ({ spot_id: this.spot.id, source, payload: {}, fetched_at: source === config.staleSource ? new Date(config.now.getTime() - 48 * 60 * 60_000).toISOString() : config.now.toISOString(), status: "ok" }));
  }
  from(table: string) { return new Query(this, table); }
  client(): SupabaseClient { return this as unknown as SupabaseClient; }
}
function failingFetchers(source: string, fn: ReturnType<typeof vi.fn>): IngestFetchers {
  return Object.fromEntries(SOURCE_IDS.map((id) => [id, id === source ? fn : vi.fn()])) as IngestFetchers;
}
describe("ingest tick logic", () => {
  it("does not refetch fresh sources", async () => {
    const now = new Date("2026-07-12T12:00:00Z"); const db = new FakeDb({ now });
    const calls = Object.fromEntries(SOURCE_IDS.map((source) => [source, vi.fn()])) as IngestFetchers;
    const result = await runIngestTick(db.client(), { now, fetchers: calls });
    expect(result.skipped).toEqual(SOURCE_IDS); for (const fn of Object.values(calls)) expect(fn).not.toHaveBeenCalled();
  });
  it("keeps the last payload and records an error when a fetch fails", async () => {
    const now = new Date("2026-07-12T12:00:00Z"); const db = new FakeDb({ now, staleSource: "open-meteo-marine" });
    const failure = vi.fn().mockResolvedValue({ ok: false, error: { source: "open-meteo-marine", message: "upstream down" } });
    const result = await runIngestTick(db.client(), { now, fetchers: failingFetchers("open-meteo-marine", failure) });
    expect(result.errors["open-meteo-marine"]).toBe("upstream down"); expect(db.upserts).toHaveLength(0);
    expect(db.updates.some((item) => item.table === "forecast_cache" && JSON.stringify(item.value).includes("error"))).toBe(true);
    expect(db.updates.some((item) => item.table === "ingest_runs" && JSON.stringify(item.value).includes("upstream down"))).toBe(true);
  });
  it("no-ops while another tick owns the lock", async () => {
    const now = new Date("2026-07-12T12:00:00Z"); const db = new FakeDb({ now, locked: true });
    const result = await runIngestTick(db.client(), { now }); expect(result.locked).toBe(true); expect(db.inserts).toHaveLength(0);
  });
});

