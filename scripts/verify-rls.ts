/**
 * V5 adversarial RLS verification against the LOCAL Supabase stack.
 * Run: npx tsx scripts/verify-rls.ts
 *
 * Creates two throwaway users, seeds private rows as user A, then attempts
 * cross-user and anonymous access that RLS must deny (and public reads that
 * RLS must allow). Prints a PASS/FAIL table and exits non-zero on any FAIL.
 * Cleans up both users (and A's storage object) via the admin API.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

function loadEnvLocal(): void {
  let raw: string;
  try {
    raw = readFileSync(path.join(process.cwd(), ".env.local"), "utf8");
  } catch {
    return;
  }
  for (const line of raw.split(/\r?\n/)) {
    const match = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/.exec(line);
    if (match && process.env[match[1]] === undefined) process.env[match[1]] = match[2];
  }
}
loadEnvLocal();

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
if (!url || !anonKey || !serviceKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY.");
  process.exit(2);
}
if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(url)) {
  console.error(`Refusing to run against non-local Supabase URL: ${url}`);
  process.exit(2);
}

const clientOptions = { auth: { autoRefreshToken: false, persistSession: false } };
const admin = createClient(url, serviceKey, clientOptions);

interface CheckResult { name: string; pass: boolean; detail: string }
const results: CheckResult[] = [];
function record(name: string, pass: boolean, detail: string): void {
  results.push({ name, pass, detail });
}

/** A denial is legitimate as either an explicit error or a silent 0-row result. */
function deniedDetail(error: { code?: string; message: string } | null, rows: number): string {
  return error ? `error ${error.code ?? "?"}: ${error.message}` : `${rows} rows`;
}

async function signIn(email: string, password: string): Promise<SupabaseClient> {
  const client = createClient(url, anonKey, clientOptions);
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw new Error(`Sign-in failed for ${email}: ${error.message}`);
  return client;
}

async function main(): Promise<void> {
  const stamp = Date.now();
  const password = `Rls-verify-${stamp}!`;
  const emailA = `rls-verify-a-${stamp}@example.com`;
  const emailB = `rls-verify-b-${stamp}@example.com`;

  const createdA = await admin.auth.admin.createUser({ email: emailA, password, email_confirm: true });
  const createdB = await admin.auth.admin.createUser({ email: emailB, password, email_confirm: true });
  if (createdA.error || !createdA.data.user || createdB.error || !createdB.data.user) {
    throw new Error(`Test user creation failed: ${createdA.error?.message ?? createdB.error?.message}`);
  }
  const userA = createdA.data.user;
  const userB = createdB.data.user;
  let memoPath: string | null = null;

  try {
    const clientA = await signIn(emailA, password);
    const clientB = await signIn(emailB, password);
    const anon = createClient(url, anonKey, clientOptions);

    const spotResult = await anon.from("spots").select("id,slug").eq("slug", "first-street-jetty").single();
    if (spotResult.error || !spotResult.data) throw new Error(`Could not load seed spot: ${spotResult.error?.message}`);
    const spotId = spotResult.data.id as string;

    // (b) Seed private rows as user A.
    const quiver = await clientA.from("quiver_items").insert({
      user_id: userA.id, kind: "board", label: "RLS test board", board_type: "shortboard",
    }).select("id").single();
    record("A inserts own quiver item", !quiver.error, quiver.error?.message ?? "1 row");

    const session = await clientA.from("sessions").insert({
      user_id: userA.id, spot_id: spotId, started_at: new Date().toISOString(),
      duration_min: 60, wave_quality: 4, notes: "RLS test session",
    }).select("id").single();
    record("A inserts own session", !session.error, session.error?.message ?? "1 row");
    if (session.error || !session.data) throw new Error("Cannot continue without A's session row.");

    memoPath = `${userA.id}/rls-verify-${stamp}.webm`;
    const upload = await clientA.storage.from("voice-memos").upload(
      memoPath, new Uint8Array([0x1a, 0x45, 0xdf, 0xa3]), { contentType: "audio/webm" },
    );
    record("A uploads memo audio to own folder", !upload.error, upload.error?.message ?? memoPath);

    const memo = await clientA.from("voice_memos").insert({
      user_id: userA.id, session_id: session.data.id, storage_path: memoPath, duration_sec: 5,
    }).select("id").single();
    record("A inserts own voice memo row", !memo.error, memo.error?.message ?? "1 row");

    const rule = await clientA.from("alert_rules").insert({
      user_id: userA.id, spot_id: spotId, mode: "custom",
      min_wave_ft: 2, max_wind_kt: 15, channels: ["push"], cooldown_hours: 12,
    }).select("id").single();
    record("A inserts own alert rule", !rule.error, rule.error?.message ?? "1 row");

    // Positive control: A sees its own private rows.
    const ownSessions = await clientA.from("sessions").select("id");
    record("A reads own sessions (control)", !ownSessions.error && (ownSessions.data?.length ?? 0) === 1,
      ownSessions.error?.message ?? `${ownSessions.data?.length ?? 0} rows`);

    // (c) User B attacks A's data.
    for (const table of ["sessions", "voice_memos", "quiver_items", "alert_rules"] as const) {
      const attempt = await clientB.from(table).select("id").eq("user_id", userA.id);
      const rows = attempt.data?.length ?? 0;
      record(`B selects A's ${table}`, !attempt.error && rows === 0, deniedDetail(attempt.error, rows));
    }

    const profileAttack = await clientB.from("profiles")
      .update({ display_name: "hacked-by-b" }).eq("id", userA.id).select("id");
    const profileRows = profileAttack.data?.length ?? 0;
    record("B updates A's profile", profileRows === 0, deniedDetail(profileAttack.error, profileRows));
    const profileCheck = await admin.from("profiles").select("display_name").eq("id", userA.id).single();
    record("A's profile unchanged after B's update", profileCheck.data?.display_name !== "hacked-by-b",
      `display_name=${profileCheck.data?.display_name}`);

    const ownDownload = await clientA.storage.from("voice-memos").download(memoPath);
    record("A downloads own voice memo file (control)", !ownDownload.error,
      ownDownload.error?.message ?? `${(await ownDownload.data?.arrayBuffer())?.byteLength ?? 0} bytes`);

    const download = await clientB.storage.from("voice-memos").download(memoPath);
    record("B downloads A's voice memo file", !!download.error, download.error?.message ?? "download succeeded");

    const cacheAttack = await clientB.from("forecast_cache").insert({
      spot_id: spotId, source: "ndbc", payload: {}, expires_at: new Date().toISOString(),
    });
    record("B inserts into forecast_cache", !!cacheAttack.error, deniedDetail(cacheAttack.error, 0));

    const scoreAttack = await clientB.from("scope_scores").insert({
      spot_id: spotId, for_time: new Date().toISOString(), score: 99,
      components: {}, confidence: "high", engine_version: "rls-test",
    });
    record("B inserts into scope_scores", !!scoreAttack.error, deniedDetail(scoreAttack.error, 0));

    // (d) Anonymous access.
    for (const table of ["spots", "forecast_cache", "scope_scores"] as const) {
      const read = await anon.from(table).select("id").limit(5);
      const rows = read.data?.length ?? 0;
      record(`Anon selects ${table} (public)`, !read.error && rows > 0, read.error?.message ?? `${rows} rows`);
    }
    const anonSessions = await anon.from("sessions").select("id");
    const anonSessionRows = anonSessions.data?.length ?? 0;
    record("Anon selects sessions", !anonSessions.error && anonSessionRows === 0,
      deniedDetail(anonSessions.error, anonSessionRows));

    const anonSessionInsert = await anon.from("sessions").insert({
      user_id: userA.id, spot_id: spotId, started_at: new Date().toISOString(),
    });
    record("Anon inserts into sessions", !!anonSessionInsert.error, deniedDetail(anonSessionInsert.error, 0));

    const anonCacheInsert = await anon.from("forecast_cache").insert({
      spot_id: spotId, source: "ndbc", payload: {}, expires_at: new Date().toISOString(),
    });
    record("Anon inserts into forecast_cache", !!anonCacheInsert.error, deniedDetail(anonCacheInsert.error, 0));

    const anonQuiverInsert = await anon.from("quiver_items").insert({
      user_id: userA.id, kind: "board", label: "anon attack",
    });
    record("Anon inserts into quiver_items", !!anonQuiverInsert.error, deniedDetail(anonQuiverInsert.error, 0));

    await clientA.auth.signOut();
    await clientB.auth.signOut();
  } finally {
    // (f) Cleanup: storage object first, then users (rows cascade on delete).
    if (memoPath) await admin.storage.from("voice-memos").remove([memoPath]);
    const deleteA = await admin.auth.admin.deleteUser(userA.id);
    const deleteB = await admin.auth.admin.deleteUser(userB.id);
    record("Cleanup: delete user A", !deleteA.error, deleteA.error?.message ?? "deleted");
    record("Cleanup: delete user B", !deleteB.error, deleteB.error?.message ?? "deleted");
  }

  // (e) Report.
  const nameWidth = Math.max(...results.map((item) => item.name.length));
  console.log(`\n${"CHECK".padEnd(nameWidth)}  RESULT  DETAIL`);
  console.log("-".repeat(nameWidth + 40));
  for (const item of results) {
    console.log(`${item.name.padEnd(nameWidth)}  ${item.pass ? "PASS " : "FAIL "}  ${item.detail}`);
  }
  const failures = results.filter((item) => !item.pass);
  console.log(`\n${results.length - failures.length}/${results.length} checks passed.`);
  if (failures.length > 0) {
    console.error("RLS verification FAILED.");
    process.exit(1);
  }
  console.log("RLS verification passed.");
}

main().catch((error) => {
  console.error("verify-rls crashed:", error);
  process.exit(1);
});
