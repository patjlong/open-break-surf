import webPush from "web-push";
import type { SupabaseClient } from "@supabase/supabase-js";

export interface AlertMessage { title: string; body: string; url: string }
export interface PushDispatchResult { attempted: number; sent: number; pruned: number }
interface PushSubscriptionRow { id: string; endpoint: string; p256dh: string; auth: string }

function pushStatus(error: unknown): number | undefined {
  if (typeof error !== "object" || error === null || !("statusCode" in error)) return undefined;
  return typeof error.statusCode === "number" ? error.statusCode : undefined;
}

export async function dispatchPush(client: SupabaseClient, userId: string, message: AlertMessage): Promise<PushDispatchResult> {
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT;
  if (!publicKey || !privateKey || !subject) {
    console.info("Alert push skipped: VAPID configuration is unset.");
    return { attempted: 0, sent: 0, pruned: 0 };
  }
  webPush.setVapidDetails(subject, publicKey, privateKey);
  const result = await client.from("push_subscriptions").select("id,endpoint,p256dh,auth").eq("user_id", userId);
  if (result.error) throw result.error;
  const subscriptions = (result.data ?? []) as PushSubscriptionRow[];
  const totals: PushDispatchResult = { attempted: subscriptions.length, sent: 0, pruned: 0 };
  await Promise.all(subscriptions.map(async (subscription) => {
    try {
      await webPush.sendNotification(
        { endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } },
        JSON.stringify(message),
      );
      totals.sent += 1;
    } catch (error) {
      if (pushStatus(error) === 404 || pushStatus(error) === 410) {
        const deletion = await client.from("push_subscriptions").delete().eq("id", subscription.id);
        if (deletion.error) throw deletion.error;
        totals.pruned += 1;
        return;
      }
      console.error("Alert push delivery failed.", error);
    }
  }));
  return totals;
}

export async function dispatchEmail(email: string, message: AlertMessage): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.ALERT_FROM_EMAIL;
  if (!apiKey || !from) {
    console.info("Alert email skipped: Resend configuration is unset.");
    return false;
  }
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [email], subject: message.title, text: `${message.body}\n\n${message.url}` }),
  });
  if (!response.ok) throw new Error(`Resend returned ${response.status}.`);
  return true;
}