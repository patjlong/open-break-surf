import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { HourlyForecast } from "@/types/forecast";
import { matchForecastHour, thresholdsFor, type AlertMode } from "@/lib/alerts/presets";

vi.mock("server-only", () => ({}));

function hour(overrides: Partial<HourlyForecast> = {}): HourlyForecast {
  const partition = { heightM: null, periodS: null, directionDeg: null };
  return {
    time: "2026-07-12T12:00:00.000Z", waveHeightM: 0.75, wavePeriodS: 9,
    waveDirectionDeg: 100, swellPrimary: partition, swellSecondary: partition,
    windWave: partition, swellPeakPeriodS: 9, seaSurfaceTempC: null,
    windSpeedMs: 4, windGustMs: null, windDirectionDeg: 280, airTempC: null,
    weatherCode: null, precipitationMm: null, ...overrides,
  };
}

const customRow = { min_wave_ft: null, max_wave_ft: null, min_period_s: null, max_wind_kt: null, wind_dirs: [] };

describe("alert preset threshold matching", () => {
  it.each([
    ["beginner", hour({ waveHeightM: 0.61, windSpeedMs: 4 })],
    ["improver", hour({ waveHeightM: 0.92, windSpeedMs: 5 })],
    ["performance", hour({ waveHeightM: 1.1, wavePeriodS: 10, windSpeedMs: 7, windDirectionDeg: 280 })],
  ] as Array<[AlertMode, HourlyForecast]>)("matches the %s preset", (mode, forecast) => {
    expect(matchForecastHour(forecast, 100, thresholdsFor(mode, customRow))).not.toBeNull();
  });

  it("rejects corrupted forecast values without throwing", () => {
    expect(matchForecastHour(hour({ waveHeightM: null }), 100, thresholdsFor("beginner", customRow))).toBeNull();
  });

  it("requires offshore wind for performance", () => {
    expect(matchForecastHour(hour({ waveHeightM: 1.1, windDirectionDeg: 100 }), 100, thresholdsFor("performance", customRow))).toBeNull();
  });
});

interface StoredEvent { rule_id: string; fired_at: string; dedupe_key: string; [key: string]: unknown }
interface DbConfig { now: Date; mode?: AlertMode; cooldownEvent?: StoredEvent; quiet?: boolean }
class Query implements PromiseLike<{ data: unknown; error: null }> {
  private operation = "select";
  private value: unknown;
  constructor(private db: FakeDb, private table: string) {}
  select() { return this; }
  insert(value: unknown) { this.operation = "insert"; this.value = value; return this; }
  update(value: unknown) { this.operation = "update"; this.value = value; return this; }
  delete() { this.operation = "delete"; return this; }
  eq() { return this; } in() { return this; } gte() { return this; } order() { return this; }
  single() { return this; }
  private result() {
    if (this.table === "alert_rules") return { data: [this.db.rule], error: null };
    if (this.table === "spots") return { data: [this.db.spot], error: null };
    if (this.table === "forecast_cache") return { data: this.db.cache, error: null };
    if (this.table === "user_settings") return { data: [this.db.settings], error: null };
    if (this.table === "alert_events" && this.operation === "select") return { data: this.db.events, error: null };
    if (this.table === "alert_events" && this.operation === "insert") {
      const event = this.value as StoredEvent;
      this.db.events.unshift(event); this.db.inserted.push(event);
      return { data: { id: this.db.inserted.length }, error: null };
    }
    return { data: null, error: null };
  }
  then<TResult1 = { data: unknown; error: null }, TResult2 = never>(onfulfilled?: ((value: { data: unknown; error: null }) => TResult1 | PromiseLike<TResult1>) | null, onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null): PromiseLike<TResult1 | TResult2> {
    return Promise.resolve(this.result()).then(onfulfilled, onrejected);
  }
}

class FakeDb {
  spot = { id: "spot-1", slug: "first-street-jetty", name: "1st Street Jetty", facing_deg: 100, timezone: "America/New_York" };
  rule: Record<string, unknown>;
  settings: Record<string, unknown>;
  cache: Array<Record<string, unknown>>;
  events: StoredEvent[];
  inserted: StoredEvent[] = [];
  auth = { admin: { getUserById: vi.fn().mockResolvedValue({ data: { user: { email: "surfer@example.com" } } }) } };
  constructor(config: DbConfig) {
    this.rule = { id: "rule-1", user_id: "user-1", spot_id: "spot-1", mode: config.mode ?? "beginner", min_wave_ft: null, max_wave_ft: null, min_period_s: null, max_wind_kt: null, wind_dirs: [], channels: ["push"], cooldown_hours: 12 };
    this.settings = { user_id: "user-1", quiet_start: config.quiet ? 0 : null, quiet_end: config.quiet ? 23 : null, email_digest: true, digest_hour: 7 };
    const forecast = hour({ time: config.now.toISOString() });
    this.cache = [
      { spot_id: "spot-1", source: "open-meteo-marine", payload: { hourly: [forecast] }, fetched_at: config.now.toISOString(), status: "ok" },
      { spot_id: "spot-1", source: "open-meteo-weather", payload: { hourly: [forecast], sun: [] }, fetched_at: config.now.toISOString(), status: "ok" },
    ];
    this.events = config.cooldownEvent ? [config.cooldownEvent] : [];
  }
  from(table: string) { return new Query(this, table); }
  client(): SupabaseClient { return this as unknown as SupabaseClient; }
}

describe("alert evaluator", () => {
  beforeEach(() => vi.restoreAllMocks());

  it("creates one event and one push attempt, then dedupes the second forced run", async () => {
    const { evaluateAlerts } = await import("@/lib/alerts/evaluate");
    const now = new Date("2026-07-12T12:00:00.000Z");
    const db = new FakeDb({ now });
    const push = vi.fn().mockResolvedValue({ attempted: 1, sent: 1, pruned: 0 });
    const first = await evaluateAlerts({ client: db.client(), now, push });
    const second = await evaluateAlerts({ client: db.client(), now, push });
    expect(first.created).toBe(1);
    expect(first.pushAttempts).toBe(1);
    expect(second.created).toBe(0);
    expect(second.skippedDedupe).toBe(1);
    expect(db.inserted).toHaveLength(1);
    expect(push).toHaveBeenCalledTimes(1);
  });

  it("respects cooldown for a different window bucket", async () => {
    const { evaluateAlerts } = await import("@/lib/alerts/evaluate");
    const now = new Date("2026-07-12T12:00:00.000Z");
    const db = new FakeDb({ now, cooldownEvent: { rule_id: "rule-1", fired_at: new Date(now.getTime() - 60 * 60_000).toISOString(), dedupe_key: "rule-1:older:0" } });
    const result = await evaluateAlerts({ client: db.client(), now, push: vi.fn() });
    expect(result.skippedCooldown).toBe(1);
    expect(db.inserted).toHaveLength(0);
  });

  it("defers quiet-hour alerts WITHOUT writing an event, so a later run can deliver", async () => {
    const { evaluateAlerts } = await import("@/lib/alerts/evaluate");
    const now = new Date("2026-07-12T12:00:00.000Z");
    const quietDb = new FakeDb({ now, quiet: true });
    const push = vi.fn().mockResolvedValue({ attempted: 1, sent: 1, pruned: 0 });
    const quietRun = await evaluateAlerts({ client: quietDb.client(), now, push });
    expect(quietRun.deferred).toBe(1);
    expect(push).not.toHaveBeenCalled();
    // No event row means no dedupe/cooldown entry: the same window is still
    // deliverable after quiet hours end (council fix - events written during
    // quiet hours were permanently swallowed by their own dedupe key).
    expect(quietDb.inserted).toHaveLength(0);
    const laterDb = new FakeDb({ now });
    const laterRun = await evaluateAlerts({ client: laterDb.client(), now, push });
    expect(laterRun.created).toBe(1);
    expect(push).toHaveBeenCalledTimes(1);
  });
});