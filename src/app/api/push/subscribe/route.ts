import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

// https-only: the dispatcher POSTs to every stored endpoint from the server,
// so a permissive scheme/host turns alert fires into an SSRF/flood primitive.
const httpsUrl = z.string().url().max(2_000).refine((value) => value.startsWith("https://"), {
  message: "Push endpoints must be https.",
});
const subscriptionSchema = z.object({ endpoint: httpsUrl, keys: z.object({ p256dh: z.string().min(1).max(500), auth: z.string().min(1).max(500) }) });
const unsubscribeSchema = z.object({ endpoint: z.string().url().max(2_000) });
/** Per-user device cap - bounds dispatch fan-out per alert fire. */
const MAX_SUBSCRIPTIONS_PER_USER = 10;
async function authenticatedClient() {
  const client = await createClient();
  const { data, error } = await client.auth.getUser();
  return { client, user: error ? null : data.user };
}

export async function POST(request: Request) {
  const parsed = subscriptionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid push subscription." }, { status: 400 });
  const { client, user } = await authenticatedClient();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const existing = await client.from("push_subscriptions").select("endpoint").eq("user_id", user.id);
  if (existing.error) return NextResponse.json({ error: "Could not save push subscription." }, { status: 500 });
  const alreadyMine = (existing.data ?? []).some((row) => row.endpoint === parsed.data.endpoint);
  if (!alreadyMine && (existing.data ?? []).length >= MAX_SUBSCRIPTIONS_PER_USER) {
    return NextResponse.json({ error: "Too many devices registered for push. Remove one first." }, { status: 409 });
  }
  const result = await client.from("push_subscriptions").upsert({
    user_id: user.id, endpoint: parsed.data.endpoint, p256dh: parsed.data.keys.p256dh,
    auth: parsed.data.keys.auth, user_agent: request.headers.get("user-agent"),
  }, { onConflict: "endpoint" });
  if (result.error?.code === "23505" || result.error?.code === "42501") {
    return NextResponse.json(
      { error: "This push endpoint is already registered to another account." },
      { status: 409 },
    );
  }
  if (result.error) return NextResponse.json({ error: "Could not save push subscription." }, { status: 500 });
  return NextResponse.json({ subscribed: true });
}

export async function DELETE(request: Request) {
  const parsed = unsubscribeSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid push subscription." }, { status: 400 });
  const { client, user } = await authenticatedClient();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const result = await client.from("push_subscriptions").delete().eq("user_id", user.id).eq("endpoint", parsed.data.endpoint);
  if (result.error) return NextResponse.json({ error: "Could not remove push subscription." }, { status: 500 });
  return NextResponse.json({ subscribed: false });
}