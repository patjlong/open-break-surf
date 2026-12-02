import type { SupabaseClient } from "@supabase/supabase-js";
import { assembleSpotBundle, type ForecastCacheRow } from "@/lib/forecast/bundle";
import type { HourlyForecast, Provenance } from "@/types/forecast";
import { dispatchEmail, dispatchPush, type AlertMessage, type PushDispatchResult } from "./dispatch";
import { matchForecastHour, thresholdsFor, type AlertMode, type CustomThresholdRow, type HourMatch } from "./presets";

interface AlertRuleRow extends CustomThresholdRow { id: string; user_id: string; spot_id: string; mode: AlertMode; channels: Array<"push" | "email">; cooldown_hours: number }
interface SpotRow { id: string; slug: string; name: string; facing_deg: number; timezone: string }
interface SettingsRow { user_id: string; quiet_start: number | null; quiet_end: number | null; email_digest: boolean; digest_hour: number }
interface EventRow { rule_id: string; fired_at: string; dedupe_key: string }
interface MatchWindow { start: string; end: string; match: HourMatch }
export interface EvaluationSummary { evaluated: number; matched: number; created: number; skippedDedupe: number; skippedCooldown: number; deferred: number; pushAttempts: number; emailsSent: number; errors: number }
export interface EvaluateOptions { client?: SupabaseClient; now?: Date; push?: typeof dispatchPush; email?: typeof dispatchEmail }

function localParts(date: Date, timezone: string): { date: string; hour: number } {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? "";
  return { date: `${part("year")}-${part("month")}-${part("day")}`, hour: Number(part("hour")) };
}

function quietAt(date: Date, timezone: string, settings: SettingsRow | undefined): boolean {
  if (settings?.quiet_start == null || settings.quiet_end == null || settings.quiet_start === settings.quiet_end) return false;
  const hour = localParts(date, timezone).hour;
  return settings.quiet_start < settings.quiet_end
    ? hour >= settings.quiet_start && hour < settings.quiet_end
    : hour >= settings.quiet_start || hour < settings.quiet_end;
}

function nextLocalHour(now: Date, timezone: string, targetHour: number, requireQuietEnd = false, settings?: SettingsRow): string {
  const rounded = new Date(now);
  rounded.setUTCMinutes(0, 0, 0);
  for (let offset = 1; offset <= 49; offset += 1) {
    const candidate = new Date(rounded.getTime() + offset * 60 * 60_000);
    if (localParts(candidate, timezone).hour === targetHour && (!requireQuietEnd || !quietAt(candidate, timezone, settings))) return candidate.toISOString();
  }
  return new Date(now.getTime() + 24 * 60 * 60_000).toISOString();
}

function firstWindow(hourly: HourlyForecast[], now: Date, facingDeg: number, thresholds: ReturnType<typeof thresholdsFor>): MatchWindow | null {
  const cutoff = now.getTime() + 48 * 60 * 60_000;
  const candidates = hourly.filter((hour) => {
    const time = new Date(hour.time).getTime();
    return Number.isFinite(time) && time >= now.getTime() && time <= cutoff;
  });
  for (let index = 0; index < candidates.length; index += 1) {
    const match = matchForecastHour(candidates[index], facingDeg, thresholds);
    if (!match) continue;
    let endIndex = index;
    while (endIndex + 1 < candidates.length && matchForecastHour(candidates[endIndex + 1], facingDeg, thresholds)) endIndex += 1;
    const end = candidates[endIndex + 1]?.time ?? new Date(new Date(candidates[endIndex].time).getTime() + 60 * 60_000).toISOString();
    return { start: candidates[index].time, end, match };
  }
  return null;
}

function dedupeKey(ruleId: string, windowStart: string, timezone: string): string {
  const local = localParts(new Date(windowStart), timezone);
  return `${ruleId}:${local.date}:${Math.floor(local.hour / 6)}`;
}
function relevantProvenance(provenance: Provenance[]): Provenance[] {
  return provenance.filter((item) => item.variable === "wave" || item.variable === "swell" || item.variable === "wind");
}
function messageFor(spot: SpotRow, window: MatchWindow): AlertMessage {
  const wave = (Math.round(window.match.waveFt * 2) / 2).toFixed(1).replace(/\.0$/, "");
  return { title: `${spot.name} alert`, body: `${wave} ft waves and ${Math.round(window.match.windKt)} kt wind match your alert.`, url: `/app/spot/${spot.slug}` };
}

export async function evaluateAlerts(options: EvaluateOptions = {}): Promise<EvaluationSummary> {
  const client = options.client ?? (await import("@/lib/supabase/admin")).createAdminClient();
  const now = options.now ?? new Date();
  const push = options.push ?? dispatchPush;
  const email = options.email ?? dispatchEmail;
  const summary: EvaluationSummary = { evaluated: 0, matched: 0, created: 0, skippedDedupe: 0, skippedCooldown: 0, deferred: 0, pushAttempts: 0, emailsSent: 0, errors: 0 };
  try {
    const rulesResult = await client.from("alert_rules").select("id,user_id,spot_id,mode,min_wave_ft,max_wave_ft,min_period_s,max_wind_kt,wind_dirs,channels,cooldown_hours").eq("is_active", true);
    if (rulesResult.error) throw rulesResult.error;
    const allRules = (rulesResult.data ?? []) as AlertRuleRow[];
    // Per-user cap: the evaluator runs on every ingest tick, so one account
    // must not be able to inflate tick work without bound.
    const RULE_CAP_PER_USER = 20;
    const perUser = new Map<string, number>();
    const rules = allRules.filter((rule) => {
      const count = (perUser.get(rule.user_id) ?? 0) + 1;
      perUser.set(rule.user_id, count);
      return count <= RULE_CAP_PER_USER;
    });
    if (rules.length === 0) return summary;
    const spotIds = [...new Set(rules.map((rule) => rule.spot_id))];
    const userIds = [...new Set(rules.map((rule) => rule.user_id))];
    const ruleIds = rules.map((rule) => rule.id);
    const [spotsResult, cacheResult, settingsResult, eventsResult] = await Promise.all([
      client.from("spots").select("id,slug,name,facing_deg,timezone").in("id", spotIds),
      client.from("forecast_cache").select("spot_id,source,payload,fetched_at,expires_at,status").in("spot_id", spotIds),
      client.from("user_settings").select("user_id,quiet_start,quiet_end,email_digest,digest_hour").in("user_id", userIds),
      client.from("alert_events").select("rule_id,fired_at,dedupe_key").in("rule_id", ruleIds).gte("fired_at", new Date(now.getTime() - 168 * 60 * 60_000).toISOString()).order("fired_at", { ascending: false }),
    ]);
    if (spotsResult.error || cacheResult.error || settingsResult.error || eventsResult.error) throw spotsResult.error ?? cacheResult.error ?? settingsResult.error ?? eventsResult.error;
    const spots = (spotsResult.data ?? []) as SpotRow[];
    const cache = (cacheResult.data ?? []) as Array<ForecastCacheRow & { spot_id: string }>;
    const settings = (settingsResult.data ?? []) as SettingsRow[];
    const events = (eventsResult.data ?? []) as EventRow[];

    for (const rule of rules) {
      summary.evaluated += 1;
      try {
        const spot = spots.find((item) => item.id === rule.spot_id);
        if (!spot) continue;
        const bundle = assembleSpotBundle(spot.slug, cache.filter((row) => row.spot_id === spot.id), now);
        const window = firstWindow(bundle.hourly, now, spot.facing_deg, thresholdsFor(rule.mode, rule));
        if (!window) continue;
        summary.matched += 1;
        const key = dedupeKey(rule.id, window.start, spot.timezone);
        if (events.some((event) => event.dedupe_key === key)) { summary.skippedDedupe += 1; continue; }
        const latest = events.find((event) => event.rule_id === rule.id);
        if (latest && now.getTime() - new Date(latest.fired_at).getTime() < rule.cooldown_hours * 60 * 60_000) { summary.skippedCooldown += 1; continue; }
        const userSettings = settings.find((item) => item.user_id === rule.user_id);
        // Quiet hours: skip WITHOUT writing an event row, so no dedupe/cooldown
        // entry exists and the first tick after quiet_end re-evaluates the same
        // window and actually delivers it (council fix: events written here were
        // permanently swallowed by their own dedupe key).
        if (quietAt(now, spot.timezone, userSettings)) { summary.deferred += 1; continue; }
        const message = messageFor(spot, window);
        const basePayload = { message, match: window.match, provenance: relevantProvenance(bundle.provenance), deferred: null };
        const insert = await client.from("alert_events").insert({
          rule_id: rule.id, fired_at: now.toISOString(), window_start: window.start, window_end: window.end,
          payload: basePayload, channel: rule.channels.includes("push") ? "push" : "email", dedupe_key: key,
        }).select("id").single();
        if (insert.error) {
          if (insert.error.code === "23505") { summary.skippedDedupe += 1; continue; }
          throw insert.error;
        }
        summary.created += 1;
        events.unshift({ rule_id: rule.id, fired_at: now.toISOString(), dedupe_key: key });
        let pushResult: PushDispatchResult | undefined;
        let emailSent = false;
        if (rule.channels.includes("push")) {
          pushResult = await push(client, rule.user_id, message);
          summary.pushAttempts += pushResult.attempted;
        }
        if (rule.channels.includes("email")) {
          const user = await client.auth.admin.getUserById(rule.user_id);
          const address = user.data.user?.email;
          if (address) emailSent = await email(address, message);
          if (emailSent) summary.emailsSent += 1;
        }
        await client.from("alert_events").update({ payload: { ...basePayload, delivery: { push: pushResult, emailSent } } }).eq("dedupe_key", key);
      } catch (error) {
        summary.errors += 1;
        console.error(`Alert rule ${rule.id} failed.`, error);
      }
    }
  } catch (error) {
    summary.errors += 1;
    console.error("Alert evaluation failed.", error);
  }
  return summary;
}

export async function evaluateAlertsAfterIngest(context: { now: Date; refreshed: string[] }): Promise<void> {
  try {
    if (context.refreshed.length > 0) await evaluateAlerts({ now: context.now });
  } catch (error) {
    console.error("Post-ingest alert hook failed.", error);
  }
}