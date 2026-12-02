"use client";

import { ArrowLeft, Save } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState, useTransition } from "react";
import { toast } from "sonner";
import { z } from "zod";

import { RatingControl } from "@/components/sessions/rating-control";
import { SPOT_TIME_ZONE, type SessionBoard, type SessionSpot } from "@/components/sessions/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { createSession, type SessionInput } from "@/lib/user/actions";

const formSchema = z.object({
  spotSlug: z.string().min(1, "Choose a surf spot."),
  startedAt: z.string().min(1, "Add the session date and time."),
  durationMin: z.number().int().positive("Duration must be greater than zero.").max(32767).optional(),
  waveQuality: z.number().int().min(1).max(5).optional(),
  crowd: z.number().int().min(1).max(5).optional(),
  boardId: z.string().uuid().optional(),
  recFollowed: z.boolean(),
  recAccurate: z.number().int().min(1).max(5).optional(),
  notes: z.string().trim().max(2000, "Keep notes under 2,000 characters.").optional(),
});

function spotDateTimeValue(date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: SPOT_TIME_ZONE,
    year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(date);
  const value = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${value.year}-${value.month}-${value.day}T${value.hour}:${value.minute}`;
}

function timeZoneOffset(value: string): string {
  const probe = new Date(`${value}:00Z`);
  const name = new Intl.DateTimeFormat("en-US", { timeZone: SPOT_TIME_ZONE, timeZoneName: "longOffset" })
    .formatToParts(probe).find((part) => part.type === "timeZoneName")?.value;
  return name?.match(/GMT([+-]\d{2}:\d{2})/)?.[1] ?? "-04:00";
}

function optionalNumber(value: string): number | undefined {
  return value.trim() === "" ? undefined : Number(value);
}

interface SessionFormProps {
  spots: SessionSpot[];
  boards: SessionBoard[];
  configurationNotice?: boolean;
}

export function SessionForm({ spots, boards, configurationNotice = false }: SessionFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [spotSlug, setSpotSlug] = useState(spots[0]?.slug ?? "");
  const [startedAt, setStartedAt] = useState(() => spotDateTimeValue());
  const [duration, setDuration] = useState("");
  const [waveQuality, setWaveQuality] = useState<number>();
  const [crowd, setCrowd] = useState<number>();
  const [boardId, setBoardId] = useState<string>();
  const [recFollowed, setRecFollowed] = useState(false);
  const [recAccurate, setRecAccurate] = useState<number>();
  const [notes, setNotes] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = formSchema.safeParse({
      spotSlug, startedAt, durationMin: optionalNumber(duration), waveQuality, crowd, boardId,
      recFollowed, recAccurate: recFollowed ? recAccurate : undefined, notes: notes.trim() || undefined,
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Check the session details.");
      return;
    }
    const input: SessionInput = {
      ...parsed.data,
      startedAt: new Date(`${parsed.data.startedAt}:00${timeZoneOffset(parsed.data.startedAt)}`).toISOString(),
    };
    startTransition(async () => {
      const result = await createSession(input);
      if (!result.ok || !result.data) {
        toast.error(result.error ?? "Could not save that session.");
        return;
      }
      toast.success("Session logged.");
      router.push(`/app/sessions/${result.data.id}`);
    });
  }

  const fieldClass = "h-11 border-border bg-background text-foreground focus-visible:border-primary focus-visible:ring-ring/30";
  const menuClass = "border-border bg-secondary text-foreground";
  const itemClass = "focus:bg-secondary focus:text-foreground";
  return (
    <form onSubmit={submit} className="space-y-6">
      {configurationNotice ? <div role="status" className="rounded-xl border border-border bg-secondary p-4 text-sm text-muted-foreground">Connect Supabase to log sessions. This page remains available for build review.</div> : null}
      <Card className="border-border bg-card shadow-none">
        <CardHeader><CardTitle className="text-xl">The basics</CardTitle></CardHeader>
        <CardContent className="grid gap-6 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="spot">Surf spot</Label>
            <Select value={spotSlug} onValueChange={setSpotSlug}><SelectTrigger id="spot" className={`${fieldClass} w-full`}><SelectValue placeholder="Choose a spot" /></SelectTrigger><SelectContent className={menuClass}>{spots.map((spot) => <SelectItem key={spot.slug} value={spot.slug} className={itemClass}>{spot.name}</SelectItem>)}</SelectContent></Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="startedAt">Started at</Label><Input id="startedAt" type="datetime-local" required value={startedAt} onChange={(event) => setStartedAt(event.target.value)} className={fieldClass} /><p className="text-xs text-muted-foreground">Virginia Beach time</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="duration">Duration in minutes <span className="text-muted-foreground">(optional)</span></Label><Input id="duration" type="number" min="1" max="32767" inputMode="numeric" value={duration} onChange={(event) => setDuration(event.target.value)} placeholder="For example, 75" className={fieldClass} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="board">Board <span className="text-muted-foreground">(optional)</span></Label>
            <Select value={boardId ?? "none"} onValueChange={(value) => setBoardId(value === "none" ? undefined : value)}><SelectTrigger id="board" className={`${fieldClass} w-full`}><SelectValue placeholder="No board selected" /></SelectTrigger><SelectContent className={menuClass}><SelectItem value="none" className={itemClass}>No board selected</SelectItem>{boards.map((board) => <SelectItem key={board.id} value={board.id} className={itemClass}>{board.label}</SelectItem>)}</SelectContent></Select>
          </div>
        </CardContent>
      </Card>
      <Card className="border-border bg-card shadow-none">
        <CardHeader><CardTitle className="text-xl">How it felt</CardTitle></CardHeader>
        <CardContent className="grid gap-8 sm:grid-cols-2">
          <RatingControl label="Wave quality" value={waveQuality} onChange={setWaveQuality} lowLabel="Poor" highLabel="Excellent" />
          <RatingControl label="Crowd" value={crowd} onChange={setCrowd} lowLabel="Quiet" highLabel="Packed" />
          <div className="space-y-5 border-t border-border pt-6 sm:col-span-2">
            <div className="flex items-center justify-between gap-5"><div><Label htmlFor="recFollowed">I followed the recommendation</Label><p className="mt-1 text-sm text-muted-foreground">Tell Open Break whether the call matched your session.</p></div><Switch id="recFollowed" checked={recFollowed} onCheckedChange={(checked) => { setRecFollowed(checked); if (!checked) setRecAccurate(undefined); }} className="data-[state=checked]:bg-primary" /></div>
            {recFollowed ? <RatingControl label="Recommendation accuracy" value={recAccurate} onChange={setRecAccurate} lowLabel="Missed" highLabel="Nailed it" /> : null}
          </div>
          <div className="space-y-2 sm:col-span-2"><Label htmlFor="notes">Session notes <span className="text-muted-foreground">(optional)</span></Label><textarea id="notes" rows={6} maxLength={2000} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="What stood out?" className="w-full resize-y rounded-md border border-border bg-background px-3 py-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring/30" /></div>
        </CardContent>
      </Card>
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between"><Button asChild type="button" variant="ghost" className="text-muted-foreground hover:bg-secondary hover:text-foreground"><Link href="/app/sessions"><ArrowLeft />Cancel</Link></Button><Button type="submit" size="lg" disabled={isPending || configurationNotice} className="bg-primary text-primary-foreground hover:bg-primary focus-visible:ring-ring"><Save />{isPending ? "Saving session" : "Save session"}</Button></div>
    </form>
  );
}
