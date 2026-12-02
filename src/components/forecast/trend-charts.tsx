'use client';

import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import type { HourlyForecast, Provenance, TideEvent, TidePoint } from '@/types/forecast';
import { chartWave, chartWind, formatSpotTime, sourcesLabel } from './format';

interface TrendChartsProps {
  hourly: HourlyForecast[];
  tideCurve: TidePoint[];
  tideEvents: TideEvent[];
  provenance: Provenance[];
  nowIso: string;
}

interface SeriesCardProps {
  title: string;
  unit: string;
  source: string;
  children: React.ReactNode;
  hasData: boolean;
}

const axis = { fill: 'var(--muted-foreground)', fontSize: 11 };
const grid = 'var(--border)';
const accent = 'var(--primary)';
const tooltipStyle = { background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 8, color: 'var(--foreground)' };

function tickTime(value: number): string {
  return formatSpotTime(new Date(value).toISOString(), { weekday: 'short', hour: 'numeric' });
}

function SeriesCard({ title, unit, source, children, hasData }: SeriesCardProps) {
  return (
    <section className='rounded-xl border border-border bg-card p-4 sm:p-5' aria-label={`${title} trend`}>
      <div className='mb-4 flex items-baseline justify-between gap-4'>
        <h3 className='text-base font-semibold text-foreground'>{title}</h3>
        <span className='font-mono text-xs text-muted-foreground'>{unit}</span>
      </div>
      <p className='mb-3 truncate text-xs text-muted-foreground' title={source}>{source}</p>
      {hasData ? (
        <div className='w-full overflow-x-auto'>
          <div className='h-56 min-w-[640px]'>{children}</div>
        </div>
      ) : (
        <div className='flex h-40 items-center justify-center border-t border-border text-sm text-muted-foreground'>
          Waiting for first forecast
        </div>
      )}
    </section>
  );
}

export function TrendCharts({ hourly, tideCurve, tideEvents, provenance, nowIso }: TrendChartsProps) {
  const now = new Date(nowIso).getTime();
  const horizon = now + 7 * 24 * 60 * 60 * 1000;
  const hourlyData = hourly
    .filter((hour) => {
      const time = new Date(hour.time).getTime();
      return time >= now - 60 * 60 * 1000 && time <= horizon;
    })
    .map((hour) => ({
      time: new Date(hour.time).getTime(),
      wave: chartWave(hour.waveHeightM),
      period: hour.swellPrimary.periodS,
      wind: chartWind(hour.windSpeedMs),
    }));
  const tideData = tideCurve.map((point) => ({ time: new Date(point.time).getTime(), height: point.heightFt }));
  const waveData = hourlyData.some((point) => point.wave != null);
  const periodData = hourlyData.some((point) => point.period != null);
  const windData = hourlyData.some((point) => point.wind != null);
  const hasTide = tideData.length > 0;

  return (
    <div className='grid gap-4 lg:grid-cols-2'>
      <SeriesCard title='Combined wave height' unit='feet' source={sourcesLabel(provenance, 'wave')} hasData={waveData}>
        <ResponsiveContainer width='100%' height='100%'>
          <AreaChart data={hourlyData} margin={{ top: 12, right: 12, left: -12, bottom: 0 }}>
            <CartesianGrid stroke={grid} vertical={false} />
            <XAxis dataKey='time' type='number' domain={['dataMin', 'dataMax']} tickFormatter={tickTime} tick={axis} stroke={grid} minTickGap={42} />
            <YAxis tick={axis} stroke={grid} width={48} unit=' ft' />
            <Tooltip labelFormatter={(value) => tickTime(Number(value))} contentStyle={tooltipStyle} />
            <Area type='monotone' dataKey='wave' name='Wave height' stroke={accent} fill='var(--secondary)' strokeWidth={2} connectNulls={false} />
          </AreaChart>
        </ResponsiveContainer>
      </SeriesCard>
      <SeriesCard title='Primary swell period' unit='seconds' source={sourcesLabel(provenance, 'swell')} hasData={periodData}>
        <ResponsiveContainer width='100%' height='100%'>
          <LineChart data={hourlyData} margin={{ top: 12, right: 12, left: -12, bottom: 0 }}>
            <CartesianGrid stroke={grid} vertical={false} />
            <XAxis dataKey='time' type='number' domain={['dataMin', 'dataMax']} tickFormatter={tickTime} tick={axis} stroke={grid} minTickGap={42} />
            <YAxis tick={axis} stroke={grid} width={48} unit=' s' />
            <Tooltip labelFormatter={(value) => tickTime(Number(value))} contentStyle={tooltipStyle} />
            <Line type='monotone' dataKey='period' name='Primary period' stroke={accent} strokeWidth={2} dot={false} connectNulls={false} />
          </LineChart>
        </ResponsiveContainer>
      </SeriesCard>
      <SeriesCard title='Wind speed' unit='knots' source={sourcesLabel(provenance, 'wind')} hasData={windData}>
        <ResponsiveContainer width='100%' height='100%'>
          <LineChart data={hourlyData} margin={{ top: 12, right: 12, left: -12, bottom: 0 }}>
            <CartesianGrid stroke={grid} vertical={false} />
            <XAxis dataKey='time' type='number' domain={['dataMin', 'dataMax']} tickFormatter={tickTime} tick={axis} stroke={grid} minTickGap={42} />
            <YAxis tick={axis} stroke={grid} width={48} unit=' kt' />
            <Tooltip labelFormatter={(value) => tickTime(Number(value))} contentStyle={tooltipStyle} />
            <Line type='monotone' dataKey='wind' name='Wind speed' stroke={accent} strokeWidth={2} dot={false} connectNulls={false} />
          </LineChart>
        </ResponsiveContainer>
      </SeriesCard>
      <SeriesCard title='Tide curve' unit='feet MLLW' source={sourcesLabel(provenance, 'tides')} hasData={hasTide}>
        <ResponsiveContainer width='100%' height='100%'>
          <AreaChart data={tideData} margin={{ top: 12, right: 12, left: -12, bottom: 0 }}>
            <CartesianGrid stroke={grid} vertical={false} />
            <XAxis dataKey='time' type='number' domain={['dataMin', 'dataMax']} tickFormatter={tickTime} tick={axis} stroke={grid} minTickGap={42} />
            <YAxis tick={axis} stroke={grid} width={48} unit=' ft' />
            <Tooltip labelFormatter={(value) => tickTime(Number(value))} contentStyle={tooltipStyle} />
            <Area type='monotone' dataKey='height' name='Tide height' stroke={accent} fill='var(--secondary)' strokeWidth={2} />
            {tideEvents.map((event) => (
              <ReferenceDot
                key={`${event.time}-${event.type}`}
                x={new Date(event.time).getTime()}
                y={event.heightFt}
                r={4}
                fill={event.type === 'H' ? 'var(--foreground)' : 'var(--primary)'}
                stroke='var(--background)'
                label={{ value: event.type === 'H' ? 'H' : 'L', fill: 'var(--foreground)', fontSize: 10, position: 'top' }}
              />
            ))}
          </AreaChart>
        </ResponsiveContainer>
      </SeriesCard>
    </div>
  );
}
