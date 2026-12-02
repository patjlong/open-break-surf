import Link from 'next/link';
import { ArrowLeft, ShieldAlert } from 'lucide-react';
import { notFound } from 'next/navigation';

import { BuoyPanel } from '@/components/forecast/buoy-panel';
import { nearestHour } from '@/components/forecast/format';
import { ProvenanceDrawer } from '@/components/forecast/provenance-drawer';
import { SwellPartitionTable } from '@/components/forecast/swell-partition-table';
import { TrendCharts } from '@/components/forecast/trend-charts';
import { ComponentBreakdown } from '@/components/scope/component-breakdown';
import { ConfidenceBadge } from '@/components/scope/confidence-badge';
import { HazardChips } from '@/components/scope/hazard-chips';
import { SwellScopeGauge } from '@/components/scope/swell-scope-gauge';
import { getSpot } from '@/config/spots';
import { getSpotBundle } from '@/lib/forecast/bundle';
import { scoreSpot } from '@/lib/scope/engine';
import { ANON_USER } from '@/lib/scope/types';

export const dynamic = 'force-dynamic';

interface SpotForecastPageProps {
  params: Promise<{ slug: string }>;
}

export default async function SpotForecastPage({ params }: SpotForecastPageProps) {
  const { slug } = await params;
  const spot = getSpot(slug);
  if (!spot) notFound();

  const now = new Date();
  const bundle = await getSpotBundle(spot.slug);
  const scope = scoreSpot(bundle, spot, ANON_USER, now);
  const currentHour = nearestHour(bundle, now);
  const waiting = bundle.hourly.length === 0;

  // Manual empty-cache check: each seeded slug reaches this page without env,
  // shows the engine's real low-confidence result, and keeps all sections safe.
  return (
    <article aria-labelledby='spot-title'>
      <Link href='/app' className='mb-7 inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-primary focus-visible:rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'>
        <ArrowLeft className='size-4' aria-hidden='true' /> All spots
      </Link>

      <header className='grid gap-8 border-b border-border pb-9 lg:grid-cols-[minmax(0,1fr)_minmax(24rem,0.75fr)] lg:items-center'>
        <div>

          <h1 id='spot-title' className='text-4xl font-semibold tracking-[-0.05em] text-foreground sm:text-5xl lg:text-6xl'>{spot.name}</h1>
          <p className='mt-5 max-w-2xl text-lg leading-8 text-muted-foreground'>{scope.explanation}</p>
          <div className='mt-5 flex flex-wrap items-center gap-3'>
            <ConfidenceBadge confidence={scope.confidence} />
            <span className='font-mono text-xs text-muted-foreground'>{scope.engineVersion}</span>
          </div>
          {scope.capApplied ? (
            <div className='mt-5 flex max-w-2xl items-start gap-3 rounded-lg border border-border bg-secondary px-4 py-3 text-sm text-foreground'>
              <ShieldAlert className='mt-0.5 size-4 shrink-0' aria-hidden='true' />
              <p>Capped at {scope.capApplied.cap} because {scope.capApplied.reason}</p>
            </div>
          ) : null}
          <div className='mt-4'><HazardChips hazards={scope.hazards} /></div>
        </div>
        <div className='grid items-center gap-6 rounded-2xl border border-border bg-card p-5 sm:grid-cols-[13rem_1fr] sm:p-6'>
          <SwellScopeGauge score={scope.score} size='hero' />
          <div>
            <h2 className='mb-5 text-sm font-semibold text-muted-foreground'>Score makeup</h2>
            <ComponentBreakdown components={scope.components} weights={scope.weights} showWeights />
          </div>
        </div>
      </header>

      {waiting ? (
        <div role='status' className='mt-7 border-l-2 border-primary bg-secondary px-4 py-3 text-sm text-muted-foreground'>
          Waiting for first forecast. Source status remains available below.
        </div>
      ) : null}

      <section className='mt-10' aria-labelledby='trends-title'>
        <div className='mb-5 max-w-2xl'>

          <h2 id='trends-title' className='mt-2 text-2xl font-semibold tracking-[-0.035em] text-foreground sm:text-3xl'>Forecast trends</h2>
          <p className='mt-2 text-sm leading-6 text-muted-foreground'>Gaps stay visible when a source has no reading. Tide predictions use feet relative to MLLW.</p>
        </div>
        <TrendCharts hourly={bundle.hourly} tideCurve={bundle.tides?.curve ?? []} tideEvents={bundle.tides?.events ?? []} provenance={bundle.provenance} nowIso={now.toISOString()} />
      </section>

      <div className='mt-10 grid gap-5 xl:grid-cols-[0.9fr_1.1fr]'>
        <SwellPartitionTable hour={currentHour} provenance={bundle.provenance} />
        <BuoyPanel buoy={bundle.buoyObs} model={currentHour} provenance={bundle.provenance} />
      </div>

      <div className='mt-10'>
        <ProvenanceDrawer bundle={bundle} />
      </div>
    </article>
  );
}
