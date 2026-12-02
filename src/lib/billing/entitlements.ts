import "server-only";

import { z } from "zod";

import { createClient } from "@/lib/supabase/server";
import { isBillingEnabled } from "./config";

const userIdSchema = z.string().uuid();

export async function isPro(userId: string): Promise<boolean> {
  if (!isBillingEnabled()) return false;

  const parsedUserId = userIdSchema.safeParse(userId);
  if (!parsedUserId.success) return false;

  try {
    const client = await createClient();
    const { data, error } = await client
      .from("subscriptions")
      .select("id")
      .eq("user_id", parsedUserId.data)
      .in("status", ["active", "trialing"])
      .limit(1)
      .maybeSingle();

    return !error && data !== null;
  } catch {
    return false;
  }
}
