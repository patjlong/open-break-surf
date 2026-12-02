import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
  createStripeClient: vi.fn(),
  createSession: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));
vi.mock("@/lib/billing/stripe", () => ({
  createStripeClient: mocks.createStripeClient,
}));

import {
  createDonationCheckout,
  createProCheckout,
} from "@/lib/billing/actions";

describe("billing checkout actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_BILLING_ENABLED = "false";
    process.env.STRIPE_SECRET_KEY = "sk_test_mock";
    process.env.STRIPE_PRICE_PRO_MONTHLY = "price_mock";
    process.env.NEXT_PUBLIC_SITE_URL = "https://example.test";
    mocks.createStripeClient.mockReturnValue({
      checkout: { sessions: { create: mocks.createSession } },
    });
  });

  it("does not authenticate or call Stripe while billing is off", async () => {
    await expect(createProCheckout()).resolves.toEqual({
      ok: false,
      error: "Billing is not enabled yet",
    });
    await expect(createDonationCheckout(500)).resolves.toEqual({
      ok: false,
      error: "Billing is not enabled yet",
    });
    expect(mocks.createClient).not.toHaveBeenCalled();
    expect(mocks.createStripeClient).not.toHaveBeenCalled();
  });

  it("creates a marked one-time donation Checkout Session", async () => {
    process.env.NEXT_PUBLIC_BILLING_ENABLED = "true";
    mocks.createSession.mockResolvedValue({ url: "https://checkout.test/donate" });

    await expect(createDonationCheckout(2500)).resolves.toEqual({
      ok: true,
      url: "https://checkout.test/donate",
    });
    expect(mocks.createSession).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: "payment",
        payment_intent_data: { metadata: { kind: "donation" } },
      }),
    );
  });

  it("creates an authenticated subscription Checkout Session", async () => {
    process.env.NEXT_PUBLIC_BILLING_ENABLED = "true";
    const customerQuery = {
      select: vi.fn(),
      eq: vi.fn(),
      maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
    };
    customerQuery.select.mockReturnValue(customerQuery);
    customerQuery.eq.mockReturnValue(customerQuery);
    mocks.createClient.mockResolvedValue({
      auth: {
        getUser: vi.fn().mockResolvedValue({
          data: {
            user: {
              id: "11111111-1111-4111-8111-111111111111",
              email: "surfer@example.com",
            },
          },
          error: null,
        }),
      },
      from: vi.fn(() => customerQuery),
    });
    mocks.createSession.mockResolvedValue({ url: "https://checkout.test/pro" });

    await expect(createProCheckout()).resolves.toEqual({
      ok: true,
      url: "https://checkout.test/pro",
    });
    expect(mocks.createSession).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: "subscription",
        client_reference_id: "11111111-1111-4111-8111-111111111111",
        customer_email: "surfer@example.com",
        subscription_data: {
          metadata: { user_id: "11111111-1111-4111-8111-111111111111" },
        },
      }),
    );
  });
});
