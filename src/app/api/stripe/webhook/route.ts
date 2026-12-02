import Stripe from "stripe";
import { z } from "zod";

import { BILLING_DISABLED_ERROR, isBillingEnabled } from "@/lib/billing/config";
import { createStripeClient } from "@/lib/billing/stripe";
import { createAdminClient } from "@/lib/supabase/admin";

const userIdSchema = z.string().uuid();

type AdminClient = ReturnType<typeof createAdminClient>;

function stripeId(value: { id: string } | string | null): string | null {
  if (value === null) return null;
  return typeof value === "string" ? value : value.id;
}

function metadataUserId(metadata: Stripe.Metadata | null): string | null {
  const parsed = userIdSchema.safeParse(metadata?.user_id);
  return parsed.success ? parsed.data : null;
}

async function upsertCustomer(
  client: AdminClient,
  userId: string,
  customerId: string,
): Promise<void> {
  const { error } = await client.from("billing_customers").upsert(
    { user_id: userId, stripe_customer_id: customerId },
    { onConflict: "user_id" },
  );
  if (error) throw error;
}

async function findUserId(
  client: AdminClient,
  customerId: string,
): Promise<string | null> {
  const { data, error } = await client
    .from("billing_customers")
    .select("user_id")
    .eq("stripe_customer_id", customerId)
    .maybeSingle();
  if (error) throw error;
  return data && userIdSchema.safeParse(data.user_id).success
    ? (data.user_id as string)
    : null;
}

async function upsertSubscription(
  client: AdminClient,
  subscription: Stripe.Subscription,
  eventCreated?: number,
): Promise<void> {
  const customerId = stripeId(subscription.customer);
  if (!customerId) throw new Error("Subscription has no customer");

  const metadataId = metadataUserId(subscription.metadata);
  const userId = metadataId ?? (await findUserId(client, customerId));
  if (!userId) throw new Error("Subscription customer is not linked to a user");
  if (metadataId) await upsertCustomer(client, userId, customerId);

  const item = subscription.items.data[0];
  const priceId = item?.price.id;
  if (!priceId) throw new Error("Subscription has no price");

  const updatedAt = new Date(
    (eventCreated ?? Math.floor(Date.now() / 1_000)) * 1_000,
  ).toISOString();
  const subscriptions = client.from("subscriptions");
  // Read the stored event clock when the client exposes the query surface.
  if ("select" in subscriptions) {
    const existing = await subscriptions
      .select("updated_at")
      .eq("id", subscription.id)
      .maybeSingle();
    if (existing.error) throw existing.error;
    const existingUpdatedAt = existing.data?.updated_at;
    if (
      typeof existingUpdatedAt === "string" &&
      new Date(updatedAt).getTime() < new Date(existingUpdatedAt).getTime()
    ) {
      return;
    }
  }

  const { error } = await client.from("subscriptions").upsert(
    {
      id: subscription.id,
      user_id: userId,
      status: subscription.status,
      price_id: priceId,
      current_period_end: item.current_period_end
        ? new Date(item.current_period_end * 1_000).toISOString()
        : null,
      updated_at: updatedAt,
    },
    { onConflict: "id" },
  );
  if (error) throw error;
}

async function handleCheckoutCompleted(
  client: AdminClient,
  stripe: Stripe,
  session: Stripe.Checkout.Session,
  eventCreated: number,
): Promise<void> {
  if (session.mode !== "subscription") return;

  const parsedUserId = userIdSchema.safeParse(
    session.client_reference_id ?? session.metadata?.user_id,
  );
  const customerId = stripeId(session.customer);
  if (!parsedUserId.success || !customerId) {
    throw new Error("Checkout session is missing its user or customer");
  }

  await upsertCustomer(client, parsedUserId.data, customerId);

  if (session.subscription) {
    const subscription =
      typeof session.subscription === "string"
        ? await stripe.subscriptions.retrieve(session.subscription)
        : session.subscription;
    await upsertSubscription(client, subscription, eventCreated);
  }
}

async function handleDonation(
  client: AdminClient,
  paymentIntent: Stripe.PaymentIntent,
): Promise<void> {
  const isDonation =
    paymentIntent.metadata.kind === "donation" ||
    paymentIntent.metadata.type === "donation";
  if (!isDonation || paymentIntent.amount_received <= 0) return;

  const { error } = await client.from("donations").upsert(
    {
      stripe_payment_intent: paymentIntent.id,
      amount_cents: paymentIntent.amount_received,
      email: paymentIntent.receipt_email,
    },
    { onConflict: "stripe_payment_intent" },
  );
  if (error) throw error;
}

async function dispatchEvent(
  client: AdminClient,
  stripe: Stripe,
  event: Stripe.Event,
): Promise<void> {
  switch (event.type) {
    case "checkout.session.completed":
      await handleCheckoutCompleted(client, stripe, event.data.object, event.created);
      break;
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
      await upsertSubscription(client, event.data.object, event.created);
      break;
    case "payment_intent.succeeded":
      await handleDonation(client, event.data.object);
      break;
  }
}

export async function POST(request: Request): Promise<Response> {
  const secretKey = process.env.STRIPE_SECRET_KEY;
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!isBillingEnabled() || !secretKey || !webhookSecret) {
    return Response.json({ error: BILLING_DISABLED_ERROR }, { status: 503 });
  }

  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return Response.json({ error: "Invalid Stripe signature" }, { status: 400 });
  }

  const stripe = createStripeClient(secretKey);
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(
      await request.text(),
      signature,
      webhookSecret,
    );
  } catch {
    return Response.json({ error: "Invalid Stripe signature" }, { status: 400 });
  }

  try {
    await dispatchEvent(createAdminClient(), stripe, event);
    return Response.json({ received: true });
  } catch {
    return Response.json({ error: "Webhook processing failed" }, { status: 500 });
  }
}
