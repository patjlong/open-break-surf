"use server";

import { z } from "zod";

import { createClient } from "@/lib/supabase/server";
import { BILLING_DISABLED_ERROR, isBillingEnabled } from "./config";
import { createStripeClient } from "./stripe";

export type CheckoutResult =
  | { ok: true; url: string }
  | { ok: false; error: string };

const donationAmountSchema = z.number().int().positive().max(1_000_000);
const siteUrlSchema = z.string().url();

function checkoutBaseUrl(): string | null {
  const configured = process.env.NEXT_PUBLIC_SITE_URL;
  if (configured && siteUrlSchema.safeParse(configured).success) {
    return configured.replace(/\/$/, "");
  }

  const vercelUrl = process.env.VERCEL_URL;
  if (vercelUrl) {
    const url = `https://${vercelUrl}`;
    if (siteUrlSchema.safeParse(url).success) return url;
  }

  return process.env.NODE_ENV === "production" ? null : "http://localhost:3000";
}

function disabled(): CheckoutResult {
  return { ok: false, error: BILLING_DISABLED_ERROR };
}

export async function createProCheckout(): Promise<CheckoutResult> {
  const secretKey = process.env.STRIPE_SECRET_KEY;
  const priceId = process.env.STRIPE_PRICE_PRO_MONTHLY;
  if (!isBillingEnabled() || !secretKey || !priceId) return disabled();

  try {
    const client = await createClient();
    const { data: authData, error: authError } = await client.auth.getUser();
    if (authError || !authData.user) {
      return { ok: false, error: "Not signed in" };
    }

    const customerResult = await client
      .from("billing_customers")
      .select("stripe_customer_id")
      .eq("user_id", authData.user.id)
      .maybeSingle();
    if (customerResult.error) {
      return { ok: false, error: "Could not start checkout" };
    }

    const baseUrl = checkoutBaseUrl();
    if (!baseUrl) return { ok: false, error: "Site URL not configured" };
    const stripe = createStripeClient(secretKey);
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: `${baseUrl}/app/settings?billing=success`,
      cancel_url: `${baseUrl}/app/settings?billing=canceled`,
      client_reference_id: authData.user.id,
      metadata: { user_id: authData.user.id },
      subscription_data: { metadata: { user_id: authData.user.id } },
      ...(customerResult.data?.stripe_customer_id
        ? { customer: customerResult.data.stripe_customer_id as string }
        : authData.user.email
          ? { customer_email: authData.user.email }
          : {}),
    });

    if (!session.url) return { ok: false, error: "Could not start checkout" };
    return { ok: true, url: session.url };
  } catch {
    return { ok: false, error: "Could not start checkout" };
  }
}

export async function createDonationCheckout(
  amountCents: number,
): Promise<CheckoutResult> {
  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!isBillingEnabled() || !secretKey) return disabled();

  const amount = donationAmountSchema.safeParse(amountCents);
  if (!amount.success) return { ok: false, error: "Invalid donation amount" };

  try {
    const baseUrl = checkoutBaseUrl();
    if (!baseUrl) return { ok: false, error: "Site URL not configured" };
    const stripe = createStripeClient(secretKey);
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: "usd",
            unit_amount: amount.data,
            product_data: { name: "Open Break Surf donation" },
          },
        },
      ],
      payment_intent_data: { metadata: { kind: "donation" } },
      success_url: `${baseUrl}/?donation=success`,
      cancel_url: `${baseUrl}/?donation=canceled`,
    });

    if (!session.url) return { ok: false, error: "Could not start checkout" };
    return { ok: true, url: session.url };
  } catch {
    return { ok: false, error: "Could not start checkout" };
  }
}
