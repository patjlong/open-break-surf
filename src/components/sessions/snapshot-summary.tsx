import { Database, Gauge, Waves, Wind } from "lucide-react";
import { z } from "zod";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const finiteNumber = z.number().finite().nullable().optional();
const snapshotSchema = z.object({
  bundleSummary: z.object({
    hour: z.object({
      waveHeightM: finiteNumber,
      wavePeriodS: finiteNumber,
      windSpeedMs: finiteNumber,
      windDirectionDeg: finiteNumber,
      seaSurfaceTempC: finiteNumber,
    }).nullable().optional(),
    tideState: z.object({ nearestPoint: z.object({ heightFt: finiteNumber }).nullable().optional() }).nullable().optional(),
    provenance: z.array(z.object({ agency: z.string(), fetchedAt: z.string(), staleness: z.string().optional() })).optional(),
  }).nullable().optional(),
  scope: z.object({ score: finiteNumber, confidence: z.object({ level: z.string() }).optional() }).nullable().optional(),
});

function display(value: number | null | undefined, suffix: string, digits = 0): string {
  return value == null ? "Unavailable" : `${value.toFixed(digits)} ${suffix}`;
}

export function SnapshotSummary({ snapshot }: { snapshot: unknown }) {
  const parsed = snapshotSchema.safeParse(snapshot);
  if (!parsed.success || !parsed.data.bundleSummary) {
    return <Card className="border-border bg-card shadow-none"><CardHeader><CardTitle className="text-xl">Conditions when you surfed</CardTitle></CardHeader><CardContent><p className="text-sm leading-6 text-muted-foreground">No conditions snapshot was saved for this session.</p></CardContent></Card>;
  }
  const summary = parsed.data.bundleSummary;
  const hour = summary.hour;
  const score = parsed.data.scope?.score;
  const sources = Array.from(new Map((summary.provenance ?? []).map((item) => [item.agency, item])).values());
  const stats = [
    { label: "Wave height", value: display(hour?.waveHeightM == null ? null : hour.waveHeightM * 3.28084, "ft", 1), icon: Waves },
    { label: "Wave period", value: display(hour?.wavePeriodS, "sec"), icon: Gauge },
    { label: "Wind", value: display(hour?.windSpeedMs == null ? null : hour.windSpeedMs * 1.94384, "kt"), icon: Wind },
    { label: "Tide", value: display(summary.tideState?.nearestPoint?.heightFt, "ft MLLW", 1), icon: Database },
  ];
  return (
    <Card className="border-border bg-card shadow-none">
      <CardHeader className="sm:grid-cols-[1fr_auto]"><div><CardTitle className="text-xl">Conditions when you surfed</CardTitle><p className="mt-2 text-sm leading-6 text-muted-foreground">Frozen at log time, so later forecast updates do not rewrite your session.</p></div>{score != null ? <div className="mt-3 sm:mt-0 sm:text-right"><p className="font-mono text-4xl font-semibold text-primary">{Math.round(score)}</p><p className="text-xs text-muted-foreground">Scope score</p></div> : null}</CardHeader>
      <CardContent>
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-secondary lg:grid-cols-4">{stats.map(({ label, value, icon: Icon }) => <div key={label} className="bg-background p-4"><dt className="flex items-center gap-2 text-xs font-semibold text-muted-foreground"><Icon className="size-3.5 text-primary" />{label}</dt><dd className="mt-2 font-mono text-base text-foreground">{value}</dd></div>)}</dl>
        <div className="mt-5 border-t border-border pt-5"><p className="text-xs font-semibold text-muted-foreground">Sources at capture</p>{sources.length ? <div className="mt-3 flex flex-wrap gap-2">{sources.map((source) => <Badge key={`${source.agency}-${source.fetchedAt}`} variant="outline" className="border-border bg-card text-muted-foreground">{source.agency} - fetched {new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York" }).format(new Date(source.fetchedAt))}</Badge>)}</div> : <p className="mt-2 text-sm text-muted-foreground">Source details were not saved with this older snapshot.</p>}</div>
      </CardContent>
    </Card>
  );
}
