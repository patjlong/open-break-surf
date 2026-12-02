import { Mic2, Plus, Star, Waves } from "lucide-react";
import Link from "next/link";
import { z } from "zod";

import { formatSessionDate } from "@/components/sessions/types";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const relation = <T extends z.ZodType>(schema: T) => z.union([schema, z.array(schema)]).nullable().transform((value) => Array.isArray(value) ? value[0] ?? null : value);
const rowSchema = z.object({
  id: z.string().uuid(),
  started_at: z.string(),
  wave_quality: z.number().int().min(1).max(5).nullable(),
  spots: relation(z.object({ name: z.string(), slug: z.string() })),
  quiver_items: relation(z.object({ label: z.string() })),
  voice_memos: z.array(z.object({ count: z.number() })).default([]),
});
type SessionRow = z.infer<typeof rowSchema>;

function parseRows(value: unknown): SessionRow[] {
  const parsed = z.array(z.unknown()).safeParse(value);
  if (!parsed.success) return [];
  return parsed.data.flatMap((row) => { const result = rowSchema.safeParse(row); return result.success ? [result.data] : []; });
}

function Stars({ value }: { value: number | null }) {
  if (value === null) return <span className="text-sm text-muted-foreground">Not rated</span>;
  return <span className="flex items-center gap-1" aria-label={`${value} out of 5 wave quality`}>{[1, 2, 3, 4, 5].map((star) => <Star key={star} aria-hidden="true" className={`size-4 ${star <= value ? "fill-primary text-primary" : "text-foreground"}`} />)}</span>;
}

export default async function SessionsPage() {
  const configured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  let sessions: SessionRow[] = [];
  let loadError: string | undefined;
  if (configured) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      const result = await supabase.from("sessions").select("id, started_at, wave_quality, spots(name, slug), quiver_items(label), voice_memos(count)").eq("user_id", user.id).order("started_at", { ascending: false });
      sessions = parseRows(result.data);
      if (result.error) loadError = "Your sessions could not be loaded. Try refreshing the page.";
    }
  }
  return (
    <section className="mx-auto max-w-6xl" aria-labelledby="sessions-title">
      <header className="mb-9 flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between"><div className="max-w-2xl"><h1 id="sessions-title" className="text-4xl font-semibold tracking-[-0.045em] sm:text-5xl">Sessions</h1><p className="mt-3 text-base leading-7 text-muted-foreground">Keep the details that turn memory into better calls.</p></div><Button asChild size="lg" className="w-full bg-primary text-primary-foreground hover:bg-primary focus-visible:ring-ring sm:w-auto"><Link href="/app/sessions/new"><Plus />Log a session</Link></Button></header>
      {loadError ? <div role="alert" className="mb-6 rounded-lg border border-border bg-secondary px-4 py-3 text-sm text-foreground">{loadError}</div> : null}
      {!configured ? <div role="status" className="mb-6 rounded-lg border border-border bg-secondary px-4 py-3 text-sm text-muted-foreground">Connect Supabase to load your private sessions.</div> : null}
      {sessions.length === 0 ? (
        <Card className="items-start border-border bg-card p-7 shadow-none sm:p-10"><div className="flex size-12 items-center justify-center rounded-full border border-border bg-secondary text-primary"><Waves /></div><div className="max-w-xl"><h2 className="text-2xl font-semibold tracking-[-0.025em]">Build your local knowledge</h2><p className="mt-2 leading-7 text-muted-foreground">Logging sessions helps Deja Vu recognize familiar conditions and makes future gear recommendations more personal.</p></div><Button asChild className="bg-primary text-primary-foreground hover:bg-primary"><Link href="/app/sessions/new">Log your first session</Link></Button></Card>
      ) : (
        <div className="space-y-3">{sessions.map((session) => <Link key={session.id} href={`/app/sessions/${session.id}`} className="group grid gap-4 rounded-xl border border-border bg-card p-5 outline-none transition-colors hover:border-border hover:bg-card focus-visible:ring-2 focus-visible:ring-ring sm:grid-cols-[1.4fr_1fr_auto] sm:items-center"><div><p className="font-medium text-foreground">{formatSessionDate(session.started_at)}</p><p className="mt-1 text-sm text-muted-foreground">{session.spots?.name ?? "Surf spot unavailable"}</p></div><div className="space-y-2"><Stars value={session.wave_quality} /><p className="text-sm text-muted-foreground">{session.quiver_items?.label ?? "No board recorded"}</p></div><div className="flex items-center gap-2 text-sm text-muted-foreground"><Mic2 className="size-4 text-primary" /><span>{session.voice_memos[0]?.count ?? 0} memo{(session.voice_memos[0]?.count ?? 0) === 1 ? "" : "s"}</span></div></Link>)}</div>
      )}
    </section>
  );
}
