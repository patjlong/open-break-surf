import { ArrowLeft, Clock3, Mic2, Star, Users } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { DeleteSessionButton } from "@/components/sessions/delete-session-button";
import { Recorder } from "@/components/sessions/recorder";
import { RetryTranscriptionButton } from "@/components/sessions/retry-transcription-button";
import { SnapshotSummary } from "@/components/sessions/snapshot-summary";
import { formatDurationMinutes, formatSessionDate } from "@/components/sessions/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const relation = <T extends z.ZodType>(schema: T) => z.union([schema, z.array(schema)]).nullable().transform((value) => Array.isArray(value) ? value[0] ?? null : value);
const sessionSchema = z.object({
  id: z.string().uuid(), started_at: z.string(), duration_min: z.number().nullable(), wave_quality: z.number().nullable(), crowd: z.number().nullable(),
  rec_followed: z.boolean().nullable(), rec_accurate: z.number().nullable(), notes: z.string().nullable(), conditions_snapshot: z.unknown().nullable(),
  spots: relation(z.object({ name: z.string(), slug: z.string() })), quiver_items: relation(z.object({ label: z.string() })),
});
const memoSchema = z.object({
  id: z.string().uuid(), duration_sec: z.number().nullable(), status: z.string(), transcript: z.string().nullable(), created_at: z.string(),
});
type Session = z.infer<typeof sessionSchema>;
type Memo = z.infer<typeof memoSchema>;

function Rating({ label, value, icon: Icon }: { label: string; value: number | null; icon: typeof Star }) {
  return <div><dt className="flex items-center gap-2 text-xs font-semibold text-muted-foreground"><Icon className="size-3.5 text-primary" />{label}</dt><dd className="mt-2 text-base text-foreground">{value === null ? "Not recorded" : `${value} / 5`}</dd></div>;
}

const statusCopy: Record<string, string> = {
  uploaded: "Uploaded",
  transcribing: "Transcribing",
  done: "Transcribed",
  failed: "Transcription failed",
  quota_exceeded: "Monthly limit reached",
} as const;

export default async function SessionDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const configured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  let session: Session | null = null;
  let memos: Memo[] = [];
  let loadError: string | undefined;
  if (configured) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      const [sessionResult, memoResult] = await Promise.all([
        supabase.from("sessions").select("id, started_at, duration_min, wave_quality, crowd, rec_followed, rec_accurate, notes, conditions_snapshot, spots(name, slug), quiver_items(label)").eq("id", id).eq("user_id", user.id).maybeSingle(),
        supabase.from("voice_memos").select("id, duration_sec, status, transcript, created_at").eq("session_id", id).eq("user_id", user.id).order("created_at", { ascending: false }),
      ]);
      const parsedSession = sessionSchema.safeParse(sessionResult.data);
      if (parsedSession.success) session = parsedSession.data;
      const parsedMemos = z.array(z.unknown()).safeParse(memoResult.data);
      if (parsedMemos.success) memos = parsedMemos.data.flatMap((row) => { const parsed = memoSchema.safeParse(row); return parsed.success ? [parsed.data] : []; });
      if (sessionResult.error || memoResult.error) loadError = "Some session details could not be loaded. Try refreshing the page.";
      if (!sessionResult.error && !sessionResult.data) notFound();
    }
  }
  if (!session) {
    return <section className="mx-auto max-w-4xl"><Button asChild variant="ghost" className="mb-6 -ml-3 text-muted-foreground"><Link href="/app/sessions"><ArrowLeft />All sessions</Link></Button><Card className="border-border bg-card p-6 shadow-none"><h1 className="text-2xl font-semibold">Session details</h1><p className="text-sm leading-6 text-muted-foreground">Connect Supabase to load this private session.</p></Card></section>;
  }
  return (
    <article className="mx-auto max-w-6xl" aria-labelledby="session-title">
      <Button asChild variant="ghost" className="mb-6 -ml-3 text-muted-foreground hover:bg-secondary hover:text-foreground"><Link href="/app/sessions"><ArrowLeft />All sessions</Link></Button>
      {loadError ? <div role="alert" className="mb-6 rounded-lg border border-border bg-secondary px-4 py-3 text-sm text-foreground">{loadError}</div> : null}
      <header className="mb-9 grid gap-6 lg:grid-cols-[1fr_auto] lg:items-end"><div><h1 id="session-title" className="text-4xl font-semibold tracking-[-0.045em] sm:text-5xl">{formatSessionDate(session.started_at)}</h1><p className="mt-3 text-base text-muted-foreground">{session.quiver_items?.label ?? "No board recorded"}</p></div><DeleteSessionButton sessionId={session.id} /></header>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(18rem,0.65fr)]">
        <div className="space-y-6">
          <Card className="border-border bg-card shadow-none"><CardHeader><CardTitle className="text-xl">Session details</CardTitle></CardHeader><CardContent><dl className="grid gap-6 sm:grid-cols-3"><div><dt className="flex items-center gap-2 text-xs font-semibold text-muted-foreground"><Clock3 className="size-3.5 text-primary" />Duration</dt><dd className="mt-2 text-base text-foreground">{formatDurationMinutes(session.duration_min)}</dd></div><Rating label="Wave quality" value={session.wave_quality} icon={Star} /><Rating label="Crowd" value={session.crowd} icon={Users} /></dl>{session.rec_followed !== null ? <><Separator className="my-6 bg-secondary" /><div className="flex flex-wrap gap-x-8 gap-y-2 text-sm"><span className="text-muted-foreground">Recommendation followed: <strong className="text-foreground">{session.rec_followed ? "Yes" : "No"}</strong></span>{session.rec_followed && session.rec_accurate !== null ? <span className="text-muted-foreground">Accuracy: <strong className="text-foreground">{session.rec_accurate} / 5</strong></span> : null}</div></> : null}{session.notes ? <><Separator className="my-6 bg-secondary" /><div><h2 className="text-sm font-semibold text-foreground">Notes</h2><p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-muted-foreground">{session.notes}</p></div></> : null}</CardContent></Card>
          <SnapshotSummary snapshot={session.conditions_snapshot} />
          <Card className="border-dashed border-border bg-background shadow-none"><CardContent><Badge variant="outline" className="border-border text-primary">Integration placeholder</Badge><h2 className="mt-4 text-xl font-semibold">Deja Vu</h2><p className="mt-2 text-sm leading-6 text-muted-foreground">You&apos;ve surfed conditions like this before will appear here after the WP-C5 matching engine is connected.</p></CardContent></Card>
        </div>
        <aside className="space-y-6" aria-labelledby="voice-memos-title">
          <div><h2 id="voice-memos-title" className="mt-2 text-2xl font-semibold">Voice memos</h2></div>
          <Recorder sessionId={session.id} />
          <div className="space-y-3">
            {memos.length === 0 ? (
              <p className="rounded-xl border border-border bg-card p-5 text-sm leading-6 text-muted-foreground">No voice memos yet. Record what is easier to say than type.</p>
            ) : memos.map((memo) => {
              const statusLabel = statusCopy[memo.status] ?? "Unknown status";
              const needsAttention = memo.status === "quota_exceeded" || memo.status === "failed" || !(memo.status in statusCopy);
              return (
                <Card key={memo.id} className="gap-4 border-border bg-card p-5 shadow-none">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-2 text-sm font-medium"><Mic2 className="size-4 text-primary" />{memo.duration_sec === null ? "Voice memo" : `${Math.floor(memo.duration_sec / 60)}:${String(memo.duration_sec % 60).padStart(2, "0")}`}</div>
                    <Badge variant="outline" className={needsAttention ? "border-border text-destructive" : "border-border text-muted-foreground"}>{statusLabel}</Badge>
                  </div>
                  {memo.transcript ? <p className="text-sm leading-7 text-foreground">{memo.transcript}</p> : <p className="text-xs leading-5 text-muted-foreground">{memo.status === "quota_exceeded" ? "You've used your 10 minutes of transcription this month." : memo.status === "failed" ? "The audio is saved, but transcription did not complete." : memo.status === "transcribing" ? "Transcript in progress." : memo.status === "uploaded" ? "Waiting for transcription." : "This memo returned a status Open Break does not recognize."}</p>}
                  {memo.status === "uploaded" ? <RetryTranscriptionButton memoId={memo.id} /> : null}
                </Card>
              );
            })}
          </div>
        </aside>
      </div>
    </article>
  );
}

