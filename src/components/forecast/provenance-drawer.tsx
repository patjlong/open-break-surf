import { ChevronDown, Database } from 'lucide-react';

import type { SourceId, SpotForecastBundle, Staleness } from '@/types/forecast';
import { formatRelativeTime } from './format';

interface ProvenanceDrawerProps {
  bundle: SpotForecastBundle;
}

const STATUS: Record<Staleness, string> = {
  fresh: 'border-primary/50 bg-primary/10 text-primary',
  aging: 'border-border bg-secondary text-muted-foreground',
  stale: 'border-destructive/50 bg-destructive/10 text-destructive',
};

const SOURCE_NAMES: Record<SourceId, string> = {
  'open-meteo-marine': 'Open-Meteo marine',
  'open-meteo-weather': 'Open-Meteo weather',
  ndbc: 'NOAA NDBC',
  'coops-predictions': 'NOAA CO-OPS predictions',
  'coops-obs': 'NOAA CO-OPS observation',
  'nws-alerts': 'NWS alerts',
  'nws-srf': 'NWS surf zone',
};

export function ProvenanceDrawer({ bundle }: ProvenanceDrawerProps) {
  return (
    <details className='group rounded-xl border border-border bg-card'>
      <summary className='flex cursor-pointer list-none items-center gap-3 px-5 py-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring'>
        <Database className='size-5 text-primary' aria-hidden='true' />
        <div className='min-w-0 flex-1'>
          <h2 className='text-lg font-semibold text-foreground'>Open Sources</h2>
          <p className='mt-1 text-sm text-muted-foreground'>{bundle.provenance.length} variable attributions - freshness included</p>
        </div>
        <ChevronDown className='size-5 text-muted-foreground transition-transform group-open:rotate-180' aria-hidden='true' />
      </summary>
      <div className='border-t border-border px-5 pb-5 pt-4'>
        {bundle.degraded.length > 0 ? (
          <div role='status' className='mb-4 rounded-lg border border-border bg-secondary px-4 py-3 text-sm text-foreground'>
            Delayed or unavailable: {bundle.degraded.map((source) => SOURCE_NAMES[source]).join(', ')}. Last-good data is shown where available.
          </div>
        ) : null}
        <ul className='divide-y divide-border'>
          {bundle.provenance.map((item) => (
            <li key={`${item.variable}-${item.source}`} className='grid gap-2 py-4 sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1.4fr)_auto] sm:items-center'>
              <div>
                <p className='font-mono text-sm text-foreground'>{item.variable}</p>
                <p className='mt-1 text-xs text-muted-foreground'>{SOURCE_NAMES[item.source]}</p>
              </div>
              <p className='text-sm text-muted-foreground'>{item.agency}{item.station ? ` - station ${item.station}` : ''}</p>
              <div className='flex items-center gap-2 sm:justify-end'>
                <span className='text-xs text-muted-foreground'>{formatRelativeTime(item.fetchedAt)}</span>
                <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${STATUS[item.staleness]}`}>{item.staleness}</span>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </details>
  );
}
