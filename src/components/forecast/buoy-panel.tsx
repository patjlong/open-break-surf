import { Activity, Waves } from 'lucide-react';

import { degToCompass, formatTemp, formatWaveHeight } from '@/lib/utils/units';
import type { BuoyObs, HourlyForecast, Provenance } from '@/types/forecast';
import { formatRelativeTime, sourceFor, sourceLabel } from './format';

interface BuoyPanelProps {
  buoy: BuoyObs | null;
  model: HourlyForecast | null;
  provenance: Provenance[];
}

function Reading({ label, value }: { label: string; value: string }) {
  return <div><dt className='text-[10px] font-semibold text-muted-foreground'>{label}</dt><dd className='mt-1 font-mono text-base text-foreground'>{value}</dd></div>;
}

export function BuoyPanel({ buoy, model, provenance }: BuoyPanelProps) {
  const observedSource = sourceFor(provenance, 'buoyObs');
  const modelSource = sourceFor(provenance, 'wave');
  return (
    <section className='rounded-xl border border-border bg-card p-5' aria-labelledby='buoy-title'>
      <div className='mb-5 flex items-start justify-between gap-4'>
        <div>
          <h2 id='buoy-title' className='text-lg font-semibold text-foreground'>Buoy vs model</h2>
          <p className='mt-1 text-sm text-muted-foreground'>Measured ocean state beside the nearest forecast hour</p>
        </div>
        <Activity className='size-5 text-primary' aria-hidden='true' />
      </div>
      <div className='grid gap-px overflow-hidden rounded-lg border border-border bg-secondary sm:grid-cols-2'>
        <div className='bg-secondary p-4'>
          <div className='mb-4 flex items-center gap-2'><Waves className='size-4 text-primary' aria-hidden='true' /><h3 className='font-semibold text-foreground'>Buoy 44014 observed</h3></div>
          {buoy ? (
            <dl className='grid grid-cols-2 gap-4'>
              <Reading label='Waves' value={formatWaveHeight(buoy.waveHeightM, 'imperial').replace('--', '-')} />
              <Reading label='Dominant period' value={buoy.dominantPeriodS == null ? '-' : `${Math.round(buoy.dominantPeriodS)} s`} />
              <Reading label='Direction' value={buoy.meanWaveDirectionDeg == null ? '-' : degToCompass(buoy.meanWaveDirectionDeg)} />
              <Reading label='Water' value={formatTemp(buoy.waterTempC, 'imperial').replace('--', '-')} />
            </dl>
          ) : <p className='py-8 text-sm text-muted-foreground'>No recent buoy data</p>}
          <p className='mt-4 text-xs text-muted-foreground'>{sourceLabel(observedSource)}{buoy ? ` - observed ${formatRelativeTime(buoy.time)}` : ''}</p>
        </div>
        <div className='bg-card p-4'>
          <h3 className='mb-4 font-semibold text-foreground'>Model nowcast</h3>
          <dl className='grid grid-cols-2 gap-4'>
            <Reading label='Waves' value={formatWaveHeight(model?.waveHeightM ?? null, 'imperial').replace('--', '-')} />
            <Reading label='Primary period' value={model?.swellPrimary.periodS == null ? '-' : `${Math.round(model.swellPrimary.periodS)} s`} />
            <Reading label='Direction' value={model?.waveDirectionDeg == null ? '-' : degToCompass(model.waveDirectionDeg)} />
            <Reading label='Model water' value={formatTemp(model?.seaSurfaceTempC ?? null, 'imperial').replace('--', '-')} />
          </dl>
          <p className='mt-4 text-xs text-muted-foreground'>{sourceLabel(modelSource)}</p>
        </div>
      </div>
    </section>
  );
}
