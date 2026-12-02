import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  constructEvent: vi.fn(),
  createAdminClient: vi.fn(),
  createStripeClient: vi.fn(),
  retrieveSubscription: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: mocks.createAdminClient,
}));
vi.mock("@/lib/billing/stripe", () => ({
  createStripeClient: mocks.createStripeClient,
}));

import { POST } from "@/app/api/stripe/webhook/route";

interface UpsertCall {
  table: string;
  row: Record<string, unknown>;
  options: { onConflict: string };
}

function adminClient() {
  const calls: UpsertCall[] = [];
  return {
    calls,
    client: {
      from: vi.fn((table: string) => ({
        upsert: vi.fn(
          (row: Record<string, unknown>, options: { onConflict: string }) => {
            calls.push({ table, row, options });
            return Promise.resolve({ error: null });
          },
        ),
      })),
    },
  };
}

function webhookRequest(): Request {
  return new Request("http://localhost/api/stripe/webhook", {
    method: "POST",
    headers: { "stripe-signature": "sig_test" },
    body: "signed-body",
  });
}

function subscriptionEvent() {
  return {
    type: "customer.subscription.updated",
    data: {
      object: {
        id: "sub_123",
        customer: "cus_123",
        metadata: { user_id: "11111111-1111-4111-8111-111111111111" },
        status: "active",
        items: {
          data: [
            {
              price: { id: "price_pro" },
              current_period_end: 1_800_000_000,
            },
          ],
        },
      },
    },
  };
}

describe("Stripe webhook", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_BILLING_ENABLED = "true";
    process.env.STRIPE_SECRET_KEY = "sk_test_mock";
    process.env.STRIPE_WEBHOOK_SECRET = "whsec_mock";
    mocks.createStripeClient.mockReturnValue({
      webhooks: { constructEvent: mocks.constructEvent },
      subscriptions: { retrieve: mocks.retrieveSubscription },
    });
  });

  it("returns 400 and does not open the database when signature verification fails", async () => {
    mocks.constructEvent.mockImplementation(() => {
      throw new Error("bad signature");
    });

    const response = await POST(webhookRequest());

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: "Invalid Stripe signature",
    });
    expect(mocks.createAdminClient).not.toHaveBeenCalled();
  });

  it("upserts the same subscription idempotently on repeated delivery", async () => {
    const admin = adminClient();
    mocks.createAdminClient.mockReturnValue(admin.client);
    mocks.constructEvent.mockReturnValue(subscriptionEvent());

    const first = await POST(webhookRequest());
    const second = await POST(webhookRequest());

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    const subscriptionWrites = admin.calls.filter(
      (call) => call.table === "subscriptions",
    );
    expect(subscriptionWrites).toHaveLength(2);
    for (const write of subscriptionWrites) {
      expect(write.options).toEqual({ onConflict: "id" });
      expect(write.row).toEqual(
        expect.objectContaining({
          id: "sub_123",
          user_id: "11111111-1111-4111-8111-111111111111",
          status: "active",
          price_id: "price_pro",
          current_period_end: new Date(1_800_000_000_000).toISOString(),
        }),
      );
    }
  });

  it("links the billing customer when subscription checkout completes", async () => {
    const admin = adminClient();
    mocks.createAdminClient.mockReturnValue(admin.client);
    mocks.constructEvent.mockReturnValue({
      type: "checkout.session.completed",
      data: {
        object: {
          mode: "subscription",
          client_reference_id: "11111111-1111-4111-8111-111111111111",
          metadata: {},
          customer: "cus_checkout",
          subscription: null,
        },
      },
    });

    const response = await POST(webhookRequest());

    expect(response.status).toBe(200);
    expect(admin.calls).toContainEqual({
      table: "billing_customers",
      row: {
        user_id: "11111111-1111-4111-8111-111111111111",
        stripe_customer_id: "cus_checkout",
      },
      options: { onConflict: "user_id" },
    });
  });

  it("upserts a marked successful PaymentIntent as a donation", async () => {
    const admin = adminClient();
    mocks.createAdminClient.mockReturnValue(admin.client);
    mocks.constructEvent.mockReturnValue({
      type: "payment_intent.succeeded",
      data: {
        object: {
          id: "pi_donation",
          metadata: { kind: "donation" },
          amount_received: 2500,
          receipt_email: "donor@example.com",
        },
      },
    });

    const response = await POST(webhookRequest());

    expect(response.status).toBe(200);
    expect(admin.calls).toContainEqual({
      table: "donations",
      row: {
        stripe_payment_intent: "pi_donation",
        amount_cents: 2500,
        email: "donor@example.com",
      },
      options: { onConflict: "stripe_payment_intent" },
    });
  });
});
