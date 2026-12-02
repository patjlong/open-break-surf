import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ createClient: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));

import { isPro } from "@/lib/billing/entitlements";

describe("isPro", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_BILLING_ENABLED = "false";
  });

  it("returns false immediately while billing is off even if an active row exists", async () => {
    mocks.createClient.mockResolvedValue({
      from: vi.fn(() => ({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        in: vi.fn().mockReturnThis(),
        limit: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn().mockResolvedValue({
          data: { id: "sub_active" },
          error: null,
        }),
      })),
    });

    await expect(
      isPro("11111111-1111-4111-8111-111111111111"),
    ).resolves.toBe(false);
    expect(mocks.createClient).not.toHaveBeenCalled();
  });

  it("recognizes an active or trialing subscription when billing is on", async () => {
    process.env.NEXT_PUBLIC_BILLING_ENABLED = "true";
    const maybeSingle = vi.fn().mockResolvedValue({
      data: { id: "sub_active" },
      error: null,
    });
    const chain = {
      select: vi.fn(),
      eq: vi.fn(),
      in: vi.fn(),
      limit: vi.fn(),
      maybeSingle,
    };
    chain.select.mockReturnValue(chain);
    chain.eq.mockReturnValue(chain);
    chain.in.mockReturnValue(chain);
    chain.limit.mockReturnValue(chain);
    mocks.createClient.mockResolvedValue({ from: vi.fn(() => chain) });

    await expect(
      isPro("11111111-1111-4111-8111-111111111111"),
    ).resolves.toBe(true);
    expect(chain.in).toHaveBeenCalledWith("status", ["active", "trialing"]);
  });
});
