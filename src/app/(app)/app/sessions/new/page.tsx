import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { z } from "zod";

import { SessionForm } from "@/components/sessions/session-form";
import type { SessionBoard } from "@/components/sessions/types";
import { Button } from "@/components/ui/button";
import { SPOTS } from "@/config/spots";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const boardSchema = z.object({ id: z.string().uuid(), label: z.string() });

export default async function NewSessionPage() {
  const configured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  let boards: SessionBoard[] = [];
  if (configured) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      const result = await supabase.from("quiver_items").select("id, label").eq("user_id", user.id).eq("kind", "board").eq("is_active", true).order("created_at", { ascending: true });
      const rows = z.array(z.unknown()).safeParse(result.data);
      if (rows.success) boards = rows.data.flatMap((row) => { const parsed = boardSchema.safeParse(row); return parsed.success ? [parsed.data] : []; });
    }
  }
  const spots = SPOTS.map(({ slug, name }) => ({ slug, name }));
  return (
    <section className="mx-auto max-w-4xl" aria-labelledby="new-session-title">
      <Button asChild variant="ghost" className="mb-6 -ml-3 text-muted-foreground hover:bg-secondary hover:text-foreground"><Link href="/app/sessions"><ArrowLeft />All sessions</Link></Button>
      <header className="mb-9 max-w-2xl"><h1 id="new-session-title" className="text-4xl font-semibold tracking-[-0.045em] sm:text-5xl">Log a session</h1><p className="mt-3 text-base leading-7 text-muted-foreground">Capture what happened while the details are still fresh.</p></header>
      <SessionForm spots={spots} boards={boards} configurationNotice={!configured} />
    </section>
  );
}
