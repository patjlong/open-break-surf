import { createBrowserClient } from "@supabase/ssr";

/** Browser client. Anon key + RLS is the security model - never widen this. */
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
}
