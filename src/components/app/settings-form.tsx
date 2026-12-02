"use client";

import { RotateCcw, Save } from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { SPOTS } from "@/config/spots";
import { DEFAULT_WEIGHTS, type ScopeWeights, type SkillLevel } from "@/lib/scope/types";
import { updateSettings } from "@/lib/user/actions";
import { cn } from "@/lib/utils";

export interface SettingsValues {
  displayName: string;
  skillLevel: SkillLevel;
  homeSpotSlug: string;
  scopeWeights: ScopeWeights;
  units: "imperial" | "metric";
  quietStart?: number;
  quietEnd?: number;
  emailDigest: boolean;
  digestHour: number;
}

const settingsSchema = z.object({
  displayName: z.string().trim().max(80, "Display name must be 80 characters or fewer."),
  skillLevel: z.enum(["beginner", "intermediate", "advanced"]),
  homeSpotSlug: z.string().refine((value) => SPOTS.some((spot) => spot.slug === value), "Choose a home spot."),
  scopeWeights: z.object({ swell: z.number().min(0).max(1), wind: z.number().min(0).max(1), tide: z.number().min(0).max(1) }),
  units: z.enum(["imperial", "metric"]),
  quietStart: z.number().int().min(0).max(23).optional(),
  quietEnd: z.number().int().min(0).max(23).optional(),
  emailDigest: z.boolean(),
  digestHour: z.number().int().min(0).max(23),
});

const skillCopy: Record<SkillLevel, string> = {
  beginner: "Earlier safety caps and shorter recommended windows.",
  intermediate: "Balanced safety caps and practical session windows.",
  advanced: "Higher condition caps and wider session windows.",
};

const hours = Array.from({ length: 24 }, (_, hour) => ({ value: String(hour), label: new Intl.DateTimeFormat("en-US", { hour: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(2026, 0, 1, hour))) }));

function normalizeWeights(weights: Record<keyof ScopeWeights, number>): ScopeWeights {
  const total = weights.swell + weights.wind + weights.tide;
  if (total <= 0) return DEFAULT_WEIGHTS;
  return { swell: weights.swell / total, wind: weights.wind / total, tide: weights.tide / total };
}

export function SettingsForm({ initialValues, configurationNotice }: { initialValues: SettingsValues; configurationNotice?: boolean }) {
  const [values, setValues] = useState(initialValues);
  const [rawWeights, setRawWeights] = useState({ swell: initialValues.scopeWeights.swell * 100, wind: initialValues.scopeWeights.wind * 100, tide: initialValues.scopeWeights.tide * 100 });
  const [saveState, setSaveState] = useState<"idle" | "saved">("idle");
  const [isPending, startTransition] = useTransition();
  const normalized = useMemo(() => normalizeWeights(rawWeights), [rawWeights]);
  const displayPct = useMemo(() => {
    const swell = Math.round(normalized.swell * 100);
    const wind = Math.round(normalized.wind * 100);
    return { swell, wind, tide: 100 - swell - wind };
  }, [normalized]);

  function save() {
    const candidate = { ...values, scopeWeights: normalized };
    const parsed = settingsSchema.safeParse(candidate);
    if (!parsed.success) { toast.error(parsed.error.issues[0]?.message ?? "Check your settings and try again."); return; }
    setSaveState("idle");
    startTransition(async () => {
      const result = await updateSettings(parsed.data);
      if (!result.ok) { toast.error(result.error ?? "Settings could not be saved."); return; }
      setValues(parsed.data);
      setSaveState("saved");
      toast.success("Settings saved.");
    });
  }

  const cardClass = "border-border bg-secondary text-foreground shadow-none";
  const secondary = "text-muted-foreground";
  return (
    <div className="space-y-6">
      {configurationNotice ? <div role="status" className="rounded-lg border border-border bg-secondary px-4 py-3 text-sm text-foreground">Supabase is not configured. You can review the settings UI, but saving is unavailable.</div> : null}

      <Card className={cardClass}>
        <CardHeader><CardTitle className="text-lg">Surf profile</CardTitle><CardDescription className={secondary}>Set the context used to shape Scope recommendations.</CardDescription></CardHeader>
        <CardContent className="grid gap-6 md:grid-cols-2">
          <div className="space-y-2"><Label htmlFor="displayName">Display name</Label><Input id="displayName" value={values.displayName} onChange={(event) => setValues({ ...values, displayName: event.target.value })} maxLength={80} className="h-11 border-border bg-background focus-visible:border-primary focus-visible:ring-ring/30" /></div>
          <div className="space-y-2"><Label htmlFor="homeSpot">Home spot</Label><Select value={values.homeSpotSlug} onValueChange={(homeSpotSlug) => setValues({ ...values, homeSpotSlug })}><SelectTrigger id="homeSpot" className="h-11 w-full border-border bg-background focus-visible:border-primary focus-visible:ring-ring/30"><SelectValue /></SelectTrigger><SelectContent className="border-border bg-secondary text-foreground">{SPOTS.map((spot) => <SelectItem key={spot.slug} value={spot.slug} className="focus:bg-secondary focus:text-foreground">{spot.name}</SelectItem>)}</SelectContent></Select></div>
          <fieldset className="space-y-3 md:col-span-2"><legend className="text-sm font-medium">Skill level</legend><div className="grid grid-cols-3 rounded-lg border border-border bg-background p-1">{(["beginner", "intermediate", "advanced"] as const).map((skill) => <button key={skill} type="button" onClick={() => setValues({ ...values, skillLevel: skill })} aria-pressed={values.skillLevel === skill} className={cn("rounded-md px-2 py-2.5 text-sm font-medium capitalize text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring", values.skillLevel === skill && "bg-secondary text-primary")}>{skill}</button>)}</div><p className={cn("text-sm", secondary)}>{skillCopy[values.skillLevel]}</p></fieldset>
        </CardContent>
      </Card>

      <Card className={cardClass}>
        <CardHeader className="gap-3 sm:grid-cols-[1fr_auto]"><div><CardTitle className="text-lg">Scope priorities</CardTitle><CardDescription className={cn("mt-2", secondary)}>Weights normalize live, so your three priorities always total 100%.</CardDescription></div><Button type="button" variant="outline" size="sm" onClick={() => setRawWeights({ swell: 50, wind: 30, tide: 20 })} className="border-border bg-transparent text-foreground hover:bg-secondary hover:text-foreground"><RotateCcw /> Reset default</Button></CardHeader>
        <CardContent className="space-y-7">{(["swell", "wind", "tide"] as const).map((key) => <div className="grid gap-3 sm:grid-cols-[7rem_1fr_3.5rem] sm:items-center" key={key}><Label htmlFor={`${key}-weight`} className="capitalize">{key}</Label><Slider id={`${key}-weight`} min={0} max={100} step={1} value={[rawWeights[key]]} onValueChange={([value]) => setRawWeights({ ...rawWeights, [key]: value ?? 0 })} aria-label={`${key} priority`} className="[&_[data-slot=slider-range]]:bg-primary [&_[data-slot=slider-track]]:bg-secondary [&_[data-slot=slider-thumb]]:border-primary" /><output htmlFor={`${key}-weight`} className="text-right font-mono text-sm text-primary">{displayPct[key]}%</output></div>)}</CardContent>
      </Card>

      <Card className={cardClass}>
        <CardHeader><CardTitle className="text-lg">Display and notifications</CardTitle><CardDescription className={secondary}>Choose units and a quieter notification rhythm.</CardDescription></CardHeader>
        <CardContent className="space-y-7">
          <fieldset className="space-y-3"><legend className="text-sm font-medium">Units</legend><div className="inline-grid grid-cols-2 rounded-lg border border-border bg-background p-1">{(["imperial", "metric"] as const).map((unit) => <button type="button" key={unit} onClick={() => setValues({ ...values, units: unit })} aria-pressed={values.units === unit} className={cn("rounded-md px-4 py-2 text-sm font-medium capitalize text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring", values.units === unit && "bg-secondary text-primary")}>{unit}</button>)}</div></fieldset>
          <div className="grid gap-4 sm:grid-cols-2"><HourSelect label="Quiet hours start" value={values.quietStart} onChange={(quietStart) => setValues({ ...values, quietStart })} /><HourSelect label="Quiet hours end" value={values.quietEnd} onChange={(quietEnd) => setValues({ ...values, quietEnd })} /></div>
          <div className="flex items-start justify-between gap-4 border-t border-border pt-6"><div><Label htmlFor="emailDigest">Email digest</Label><p className={cn("mt-1 text-sm", secondary)}>Receive one concise forecast summary.</p></div><Switch id="emailDigest" checked={values.emailDigest} onCheckedChange={(emailDigest) => setValues({ ...values, emailDigest })} className="data-[state=checked]:bg-primary" /></div>
          {values.emailDigest ? <HourSelect label="Digest delivery time" value={values.digestHour} required onChange={(digestHour) => setValues({ ...values, digestHour: digestHour ?? 6 })} /> : null}
        </CardContent>
      </Card>

      <div className="sticky bottom-20 flex justify-end border-t border-border bg-background/95 py-4 backdrop-blur md:bottom-0"><Button type="button" onClick={save} disabled={isPending || configurationNotice} className="h-11 bg-primary text-primary-foreground hover:bg-primary focus-visible:ring-ring"><Save />{isPending ? "Saving" : saveState === "saved" ? "Saved" : "Save settings"}</Button></div>
    </div>
  );
}

function HourSelect({ label, value, onChange, required = false }: { label: string; value?: number; onChange: (value: number | undefined) => void; required?: boolean }) {
  const id = label.toLowerCase().replaceAll(" ", "-");
  return <div className="space-y-2"><Label htmlFor={id}>{label}</Label><Select value={value === undefined ? "none" : String(value)} onValueChange={(next) => onChange(next === "none" ? undefined : Number(next))}><SelectTrigger id={id} className="h-11 w-full border-border bg-background focus-visible:border-primary focus-visible:ring-ring/30"><SelectValue placeholder="Not set" /></SelectTrigger><SelectContent className="border-border bg-secondary text-foreground">{!required ? <SelectItem value="none" className="focus:bg-secondary focus:text-foreground">Not set</SelectItem> : null}{hours.map((hour) => <SelectItem key={hour.value} value={hour.value} className="focus:bg-secondary focus:text-foreground">{hour.label}</SelectItem>)}</SelectContent></Select></div>;
}

