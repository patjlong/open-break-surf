import { createClient as createSupabaseClient } from "@supabase/supabase-js";

/**
 * Cookie-free anon client for PUBLIC read paths (/tv, ISR pages). Reads only
 * world-readable tables (RLS public-read policies). Never carries a user
 * session - using the cookie-bound server client on an ISR page silently
 * forces the whole route dynamic (council finding, Wave B).
 */
export function createPublicClient() {
  return createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}
