"use server";

/**
 * User-data server actions - THE contract between backend (WP-C2) and UI
 * (WP-U2/U4). Signatures are frozen.
 *
 * Manual smoke path: sign in, mutate each form under /app, upload a WebM to
 * the returned voice-memos storage path, request transcription, then confirm
 * the matching private rows and page refreshes while signed in as that user.
 */
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { getSpot } from "@/config/spots";
import { getSpotBundle } from "@/lib/forecast/bundle";
import { normalizeWeights, scoreSpot } from "@/lib/scope/engine";
import { DEFAULT_WEIGHTS, type ScopeWeights } from "@/lib/scope/types";
import { createClient } from "@/lib/supabase/server";
import { getTranscriptionProvider } from "@/lib/transcribe/provider";
import { trimBundleForSession } from "./snapshot";

export interface QuiverItemInput {
  kind: "board" | "wetsuit" | "accessory";
  label: string;
  boardType?: string;
  lengthIn?: number;
  volumeL?: number;
  wetsuitThicknessMm?: string;
  accessoryType?: "boots" | "gloves" | "hood";
  size?: string;
  notes?: string;
}

export interface SessionInput {
  spotSlug: string;
  startedAt: string;
  durationMin?: number;
  waveQuality?: number;
  crowd?: number;
  boardId?: string;
  recFollowed?: boolean;
  recAccurate?: number;
  notes?: string;
}

export interface SettingsInput {
  displayName?: string;
  skillLevel?: "beginner" | "intermediate" | "advanced";
  homeSpotSlug?: string;
  scopeWeights?: ScopeWeights;
  units?: "imperial" | "metric";
  quietStart?: number;
  quietEnd?: number;
  emailDigest?: boolean;
  digestHour?: number;
}

export interface ActionResult<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}

const idSchema = z.string().uuid();
const optionalText = z.string().trim().max(2_000).optional();
const quiverSchema = z.object({
  id: idSchema.optional(),
  kind: z.enum(["board", "wetsuit", "accessory"]),
  label: z.string().trim().min(1).max(120),
  boardType: z.enum(["shortboard", "fish", "funboard", "longboard", "groveler", "gun", "soft-top"]).optional(),
  lengthIn: z.number().positive().finite().max(999.9).optional(),
  volumeL: z.number().positive().finite().max(999.9).optional(),
  wetsuitThicknessMm: z.string().trim().max(40).optional(),
  accessoryType: z.enum(["boots", "gloves", "hood"]).optional(),
  size: z.string().trim().max(40).optional(),
  notes: optionalText,
});
const sessionSchema = z.object({
  spotSlug: z.string().trim().min(1).max(120),
  startedAt: z.string().datetime({ offset: true }),
  durationMin: z.number().int().positive().max(32_767).optional(),
  waveQuality: z.number().int().min(1).max(5).optional(),
  crowd: z.number().int().min(1).max(5).optional(),
  boardId: idSchema.optional(),
  recFollowed: z.boolean().optional(),
  recAccurate: z.number().int().min(1).max(5).optional(),
  notes: optionalText,
});
const weightsSchema = z.object({
  swell: z.number().finite().nonnegative(),
  wind: z.number().finite().nonnegative(),
  tide: z.number().finite().nonnegative(),
}).refine((weights) => weights.swell + weights.wind + weights.tide > 0, {
  message: "At least one Scope weight must be greater than zero.",
});
const settingsSchema = z.object({
  displayName: z.string().trim().min(1).max(120).optional(),
  skillLevel: z.enum(["beginner", "intermediate", "advanced"]).optional(),
  homeSpotSlug: z.string().trim().min(1).max(120).optional(),
  scopeWeights: weightsSchema.optional(),
  units: z.enum(["imperial", "metric"]).optional(),
  quietStart: z.number().int().min(0).max(23).optional(),
  quietEnd: z.number().int().min(0).max(23).optional(),
  emailDigest: z.boolean().optional(),
  digestHour: z.number().int().min(0).max(23).optional(),
});
const voiceMemoSchema = z.object({
  sessionId: idSchema,
  durationSec: z.number().int().positive().max(32_767),
});

type ServerClient = Awaited<ReturnType<typeof createClient>>;

async function authenticate(): Promise<
  | { client: ServerClient; userId: string; error?: never }
  | { client?: never; userId?: never; error: ActionResult<never> }
> {
  try {
    const client = await createClient();
    const { data, error } = await client.auth.getUser();
    if (error || !data.user) return { error: { ok: false, error: "Not signed in" } };
    return { client, userId: data.user.id };
  } catch {
    return { error: { ok: false, error: "Not signed in" } };
  }
}

function invalidInput<T = undefined>(error: z.ZodError): ActionResult<T> {
  return { ok: false, error: error.issues[0]?.message ?? "Invalid input" };
}

function databaseError<T = undefined>(message: string): ActionResult<T> {
  return { ok: false, error: message };
}

export async function upsertQuiverItem(
  input: QuiverItemInput & { id?: string },
): Promise<ActionResult<{ id: string }>> {
  const auth = await authenticate();
  if (auth.error) return auth.error;
  const parsed = quiverSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const { id, ...item } = parsed.data;
  const row = {
    user_id: auth.userId,
    kind: item.kind,
    label: item.label,
    board_type: item.boardType ?? null,
    length_in: item.lengthIn ?? null,
    volume_l: item.volumeL ?? null,
    wetsuit_thickness_mm: item.wetsuitThicknessMm ?? null,
    accessory_type: item.accessoryType ?? null,
    size: item.size ?? null,
    notes: item.notes ?? null,
  };
  try {
    const query = id
      ? auth.client.from("quiver_items").update(row).eq("id", id).eq("user_id", auth.userId)
      : auth.client.from("quiver_items").insert(row);
    const { data, error } = await query.select("id").single();
    if (error || !data) return databaseError("Could not save that quiver item.");
    revalidatePath("/app/quiver");
    return { ok: true, data: { id: data.id as string } };
  } catch {
    return databaseError("Could not save that quiver item.");
  }
}

export async function deleteQuiverItem(id: string): Promise<ActionResult> {
  const auth = await authenticate();
  if (auth.error) return auth.error;
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) return invalidInput(parsed.error);
  try {
    const { error } = await auth.client.from("quiver_items").delete().eq("id", parsed.data).eq("user_id", auth.userId);
    if (error) return databaseError("Could not delete that quiver item.");
    revalidatePath("/app/quiver");
    return { ok: true };
  } catch {
    return databaseError("Could not delete that quiver item.");
  }
}

export async function createSession(input: SessionInput): Promise<ActionResult<{ id: string }>> {
  const auth = await authenticate();
  if (auth.error) return auth.error;
  const parsed = sessionSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const spot = getSpot(parsed.data.spotSlug);
  if (!spot) return { ok: false, error: "Unknown surf spot." };
  try {
    if (parsed.data.boardId) {
      const board = await auth.client.from("quiver_items").select("id")
        .eq("id", parsed.data.boardId).eq("user_id", auth.userId).maybeSingle();
      if (!board.data) return { ok: false, error: "That board is not in your quiver." };
    }
    const [spotResult, profileResult, settingsResult, bundle] = await Promise.all([
      auth.client.from("spots").select("id").eq("slug", spot.slug).single(),
      auth.client.from("profiles").select("skill_level").eq("id", auth.userId).single(),
      auth.client.from("user_settings").select("scope_weights").eq("user_id", auth.userId).single(),
      getSpotBundle(spot.slug),
    ]);
    if (spotResult.error || !spotResult.data) return databaseError("Could not find that surf spot.");
    if (profileResult.error || !profileResult.data || settingsResult.error || !settingsResult.data) {
      return databaseError("Could not load your Scope settings.");
    }
    const skillLevel = z.enum(["beginner", "intermediate", "advanced"])
      .catch("intermediate")
      .parse(profileResult.data.skill_level);
    const parsedWeights = weightsSchema.safeParse(settingsResult.data.scope_weights);
    const weights = parsedWeights.success ? parsedWeights.data : DEFAULT_WEIGHTS;
    const startedAt = new Date(parsed.data.startedAt);
    const scope = scoreSpot(bundle, spot, { skillLevel, weights }, startedAt);
    const { data, error } = await auth.client.from("sessions").insert({
      user_id: auth.userId,
      spot_id: spotResult.data.id,
      started_at: startedAt.toISOString(),
      duration_min: parsed.data.durationMin ?? null,
      wave_quality: parsed.data.waveQuality ?? null,
      crowd: parsed.data.crowd ?? null,
      board_id: parsed.data.boardId ?? null,
      rec_followed: parsed.data.recFollowed ?? null,
      rec_accurate: parsed.data.recAccurate ?? null,
      notes: parsed.data.notes ?? null,
      conditions_snapshot: { bundleSummary: trimBundleForSession(bundle, startedAt), scope },
    }).select("id").single();
    if (error || !data) return databaseError("Could not save that session.");
    revalidatePath("/app/sessions");
    return { ok: true, data: { id: data.id as string } };
  } catch {
    return databaseError("Could not save that session.");
  }
}

export async function deleteSession(id: string): Promise<ActionResult> {
  const auth = await authenticate();
  if (auth.error) return auth.error;
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) return invalidInput(parsed.error);
  try {
    const { error } = await auth.client.from("sessions").delete().eq("id", parsed.data).eq("user_id", auth.userId);
    if (error) return databaseError("Could not delete that session.");
    revalidatePath("/app/sessions");
    return { ok: true };
  } catch {
    return databaseError("Could not delete that session.");
  }
}

export async function createVoiceMemo(
  sessionId: string,
  durationSec: number,
): Promise<ActionResult<{ memoId: string; storagePath: string }>> {
  const auth = await authenticate();
  if (auth.error) return auth.error;
  const parsed = voiceMemoSchema.safeParse({ sessionId, durationSec });
  if (!parsed.success) return invalidInput(parsed.error);
  try {
    const session = await auth.client.from("sessions").select("id")
      .eq("id", parsed.data.sessionId).eq("user_id", auth.userId).single();
    if (session.error || !session.data) return databaseError("Could not find that session.");
    const memoId = crypto.randomUUID();
    const storagePath = auth.userId + "/" + memoId + ".webm";
    const { error } = await auth.client.from("voice_memos").insert({
      id: memoId,
      user_id: auth.userId,
      session_id: parsed.data.sessionId,
      storage_path: storagePath,
      duration_sec: parsed.data.durationSec,
      status: "uploaded",
    });
    if (error) return databaseError("Could not create that voice memo.");
    revalidatePath("/app/sessions");
    return { ok: true, data: { memoId, storagePath } };
  } catch {
    return databaseError("Could not create that voice memo.");
  }
}

function monthBounds(now: Date): { start: string; end: string } {
  return {
    start: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString(),
    end: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toISOString(),
  };
}

function quotaSeconds(): number {
  const configured = z.coerce.number().positive().finite()
    .safeParse(process.env.TRANSCRIBE_QUOTA_MIN_PER_MONTH ?? "10");
  return (configured.success ? configured.data : 10) * 60;
}

export async function requestTranscription(memoId: string): Promise<ActionResult> {
  const auth = await authenticate();
  if (auth.error) return auth.error;
  const parsed = idSchema.safeParse(memoId);
  if (!parsed.success) return invalidInput(parsed.error);
  const provider = getTranscriptionProvider();
  if (provider.name === "disabled") {
    return { ok: false, error: "Voice memo transcription is currently disabled." };
  }
  try {
    const memoResult = await auth.client.from("voice_memos")
      .select("id, storage_path, duration_sec, status")
      .eq("id", parsed.data).eq("user_id", auth.userId).single();
    if (memoResult.error || !memoResult.data) return databaseError("Could not find that voice memo.");
    const memo = memoResult.data;
    if (memo.status === "done" || memo.status === "transcribing") return { ok: true };

    const bounds = monthBounds(new Date());
    // Durable usage = permanent ledger rows (survive memo/session deletion)
    // plus memos currently in flight. Never derived from deletable rows alone.
    const [ledgerResult, inFlightResult] = await Promise.all([
      auth.client.from("transcription_ledger").select("seconds")
        .eq("user_id", auth.userId)
        .gte("created_at", bounds.start).lt("created_at", bounds.end),
      auth.client.from("voice_memos").select("duration_sec")
        .eq("user_id", auth.userId).eq("status", "transcribing")
        .gte("created_at", bounds.start).lt("created_at", bounds.end),
    ]);
    if (ledgerResult.error || inFlightResult.error) {
      return databaseError("Could not check transcription quota.");
    }
    const usedSeconds =
      (ledgerResult.data ?? []).reduce(
        (sum, row) => sum + (typeof row.seconds === "number" ? row.seconds : 0), 0) +
      (inFlightResult.data ?? []).reduce(
        (sum, row) => sum + (typeof row.duration_sec === "number" ? row.duration_sec : 0), 0);
    if (typeof memo.duration_sec !== "number" || memo.duration_sec <= 0) {
      return { ok: false, error: "This voice memo does not have a valid duration." };
    }
    const durationSec = memo.duration_sec;
    if (usedSeconds + durationSec > quotaSeconds()) {
      const quotaUpdate = await auth.client.from("voice_memos").update({ status: "quota_exceeded" })
        .eq("id", memo.id).eq("user_id", auth.userId);
      if (quotaUpdate.error) return databaseError("Could not update transcription quota status.");
      revalidatePath("/app/sessions");
      return { ok: false, error: "This memo would exceed your monthly transcription allowance." };
    }

    const claim = await auth.client.from("voice_memos").update({ status: "transcribing" })
      .eq("id", memo.id).eq("user_id", auth.userId).eq("status", memo.status)
      .select("id").maybeSingle();
    if (claim.error) return databaseError("Could not start transcription.");
    if (!claim.data) return { ok: true };

    // Recheck after reserving the memo as transcribing (closes the concurrent
    // near-limit race), using the same durable ledger + in-flight accounting.
    const [reservedLedger, reservedInFlight] = await Promise.all([
      auth.client.from("transcription_ledger").select("seconds")
        .eq("user_id", auth.userId)
        .gte("created_at", bounds.start).lt("created_at", bounds.end),
      auth.client.from("voice_memos").select("duration_sec")
        .eq("user_id", auth.userId).eq("status", "transcribing")
        .gte("created_at", bounds.start).lt("created_at", bounds.end),
    ]);
    if (reservedLedger.error || reservedInFlight.error) {
      return databaseError("Could not confirm transcription quota.");
    }
    const reservedSeconds =
      (reservedLedger.data ?? []).reduce(
        (sum, row) => sum + (typeof row.seconds === "number" ? row.seconds : 0), 0) +
      (reservedInFlight.data ?? []).reduce(
        (sum, row) => sum + (typeof row.duration_sec === "number" ? row.duration_sec : 0), 0);
    if (reservedSeconds > quotaSeconds()) {
      const quotaUpdate = await auth.client.from("voice_memos")
        .update({ status: "quota_exceeded" }).eq("id", memo.id).eq("user_id", auth.userId);
      if (quotaUpdate.error) return databaseError("Could not update transcription quota status.");
      revalidatePath("/app/sessions");
      return { ok: false, error: "This memo would exceed your monthly transcription allowance." };
    }

    try {
      const download = await auth.client.storage.from("voice-memos").download(memo.storage_path);
      if (download.error || !download.data) throw new Error("Audio download failed.");
      // Billed seconds are floored by actual file size (~12 kB/s opus), so a
      // spoofed short duration cannot buy a long transcription.
      const sizeFloorSec = Math.ceil(download.data.size / 12_000);
      const billedSec = Math.max(durationSec, sizeFloorSec);
      if (reservedSeconds - durationSec + billedSec > quotaSeconds()) {
        await auth.client.from("voice_memos").update({ status: "quota_exceeded" })
          .eq("id", memo.id).eq("user_id", auth.userId);
        revalidatePath("/app/sessions");
        return { ok: false, error: "This memo's audio is larger than your remaining transcription allowance." };
      }
      const filename = memo.storage_path.split("/").at(-1) ?? memo.id + ".webm";
      const transcript = await provider.transcribe(download.data, filename);
      const completed = await auth.client.from("voice_memos")
        .update({ transcript, status: "done" }).eq("id", memo.id).eq("user_id", auth.userId);
      if (completed.error) throw new Error("Transcript update failed.");
      // Permanent charge; unique memo_id makes retries idempotent.
      await auth.client.from("transcription_ledger")
        .insert({ user_id: auth.userId, memo_id: memo.id, seconds: billedSec });
      revalidatePath("/app/sessions");
      return { ok: true };
    } catch {
      await auth.client.from("voice_memos").update({ transcript: null, status: "failed" })
        .eq("id", memo.id).eq("user_id", auth.userId);
      revalidatePath("/app/sessions");
      return { ok: false, error: "Transcription failed. Please try again." };
    }
  } catch {
    return databaseError("Could not transcribe that voice memo.");
  }
}

export async function updateSettings(input: SettingsInput): Promise<ActionResult> {
  const auth = await authenticate();
  if (auth.error) return auth.error;
  const parsed = settingsSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  try {
    let homeSpotId: string | undefined;
    if (parsed.data.homeSpotSlug !== undefined) {
      const spot = getSpot(parsed.data.homeSpotSlug);
      if (!spot) return { ok: false, error: "Unknown home surf spot." };
      const result = await auth.client.from("spots").select("id").eq("slug", spot.slug).single();
      if (result.error || !result.data) return databaseError("Could not find that home surf spot.");
      homeSpotId = result.data.id as string;
    }

    const profileUpdate: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (parsed.data.displayName !== undefined) profileUpdate.display_name = parsed.data.displayName;
    if (parsed.data.skillLevel !== undefined) profileUpdate.skill_level = parsed.data.skillLevel;
    if (homeSpotId !== undefined) profileUpdate.home_spot_id = homeSpotId;

    const settingsUpdate: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (parsed.data.scopeWeights !== undefined) {
      settingsUpdate.scope_weights = normalizeWeights(parsed.data.scopeWeights);
    }
    if (parsed.data.units !== undefined) settingsUpdate.units = parsed.data.units;
    if (parsed.data.quietStart !== undefined) settingsUpdate.quiet_start = parsed.data.quietStart;
    if (parsed.data.quietEnd !== undefined) settingsUpdate.quiet_end = parsed.data.quietEnd;
    if (parsed.data.emailDigest !== undefined) settingsUpdate.email_digest = parsed.data.emailDigest;
    if (parsed.data.digestHour !== undefined) settingsUpdate.digest_hour = parsed.data.digestHour;

    if (Object.keys(profileUpdate).length > 1) {
      const { error } = await auth.client.from("profiles").update(profileUpdate).eq("id", auth.userId);
      if (error) return databaseError("Could not update your profile settings.");
    }
    if (Object.keys(settingsUpdate).length > 1) {
      const { error } = await auth.client.from("user_settings")
        .update(settingsUpdate).eq("user_id", auth.userId);
      if (error) return databaseError("Could not update your app settings.");
    }
    revalidatePath("/app/settings");
    return { ok: true };
  } catch {
    return databaseError("Could not update your settings.");
  }
}
