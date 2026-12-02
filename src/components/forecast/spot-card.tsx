import Link from 'next/link';
import { ArrowUpRight, Clock3 } from 'lucide-react';

import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { ComponentBreakdown } from '@/components/scope/component-breakdown';
import { ConfidenceBadge } from '@/components/scope/confidence-badge';
import { HazardChips } from '@/components/scope/hazard-chips';
import { SwellScopeGauge } from '@/components/scope/swell-scope-gauge';
import type { ScopeResult, SpotConfig } from '@/lib/scope/types';
import type { SpotForecastBundle } from '@/types/forecast';
import { displayValues, formatWindow, nearestHour, sourceFor, sourceLabel, sourcesLabel, tideState } from './format';
import { StatTiles } from './stat-tiles';

interface SpotCardProps {
  spot: SpotConfig;
  bundle: SpotForecastBundle;
  scope: ScopeResult;
  now: Date;
  isHome: boolean;
}

export function SpotCard({ spot, bundle, scope, now, isHome }: SpotCardProps) {
  const hour = nearestHour(bundle, now);
  const values = displayValues(hour, bundle.waterTempC);
  const stats = [
    { label: 'Waves', value: values.wave, source: sourceLabel(sourceFor(bundle.provenance, 'wave')) },
    { label: 'Period', value: values.period, source: sourceLabel(sourceFor(bundle.provenance, 'swell')) },
    { label: 'Wind', value: values.wind, source: sourceLabel(sourceFor(bundle.provenance, 'wind')) },
    { label: 'Tide', value: tideState(bundle, now), source: sourceLabel(sourceFor(bundle.provenance, 'tides')) },
    { label: 'Water', value: values.water, source: sourcesLabel(bundle.provenance, 'waterTemp') },
  ];

  return (
    <Card className='group gap-0 overflow-hidden border-border bg-card py-0 shadow-none transition-colors hover:border-primary/60'>
      <CardHeader className='flex-row items-start justify-between gap-4 px-5 pb-0 pt-5 sm:px-6 sm:pt-6'>
        <div>
          <div className='mb-2 flex items-center gap-2'>
            <p className='text-xs font-semibold text-primary'>{isHome ? 'Home break' : 'Virginia Beach'}</p>
          </div>
          <h2 className='text-2xl font-semibold tracking-[-0.035em] text-foreground'>
            <Link href={`/app/spot/${spot.slug}`} className='rounded-sm outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-ring'>
              {spot.name}
            </Link>
          </h2>
        </div>
        <ArrowUpRight className='mt-1 size-5 text-muted-foreground transition-colors group-hover:text-primary' aria-hidden='true' />
      </CardHeader>
      <CardContent className='px-5 pb-5 pt-4 sm:px-6 sm:pb-6'>
        <div className='grid items-center gap-5 sm:grid-cols-[11rem_1fr]'>
          <SwellScopeGauge score={scope.score} />
          <div className='space-y-4'>
            <ComponentBreakdown components={scope.components} />
            <ConfidenceBadge confidence={scope.confidence} />
          </div>
        </div>
        <p className='mt-4 min-h-12 text-sm leading-6 text-muted-foreground'>{scope.explanation}</p>
        <div className='relative z-20 mt-4'><HazardChips hazards={scope.hazards} /></div>
        <div className='mt-5'><StatTiles stats={stats} /></div>
        <div className='mt-4 flex min-h-9 flex-wrap items-center justify-between gap-3 border-t border-border pt-4 text-sm text-muted-foreground'>
          <span className='flex items-center gap-2'>
            <Clock3 className='size-4 text-primary' aria-hidden='true' />
            {scope.bestWindows[0]
              ? <>Best window: <strong className='font-semibold text-foreground'>{formatWindow(scope.bestWindows[0].start, scope.bestWindows[0].end)}</strong></>
              : <>No best window identified yet</>}
          </span>
          <Link href={`/app/spot/${spot.slug}`} className='inline-flex items-center gap-1 rounded-sm font-semibold text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring'>
            View spot <ArrowUpRight className='size-4' aria-hidden='true' />
          </Link>
        </div>      </CardContent>
    </Card>
  );
}
