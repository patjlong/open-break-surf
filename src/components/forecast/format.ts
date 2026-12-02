import type { HourlyForecast, Provenance, SpotForecastBundle } from '@/types/forecast';
import { degToCompass, formatTemp, formatWaveHeight, formatWind, mToFt, msToKt, roundHalf } from '@/lib/utils/units';

export const SPOT_TIMEZONE = 'America/New_York';

export function nearestHour(bundle: SpotForecastBundle, at: Date): HourlyForecast | null {
  let nearest: HourlyForecast | null = null;
  let distance = Number.POSITIVE_INFINITY;
  for (const hour of bundle.hourly) {
    const candidate = Math.abs(new Date(hour.time).getTime() - at.getTime());
    if (candidate < distance) {
      nearest = hour;
      distance = candidate;
    }
  }
  return nearest;
}

export function sourceFor(provenance: Provenance[], variable: string): Provenance | undefined {
  return provenance.find((item) => item.variable === variable);
}

export function sourceLabel(item: Provenance | undefined): string {
  if (!item) return 'Source unavailable';
  return `${item.agency} - ${item.staleness}`;
}

export function sourcesLabel(provenance: Provenance[], variable: string): string {
  const labels = provenance.filter((item) => item.variable === variable).map(sourceLabel);
  return labels.length > 0 ? labels.join(' / ') : 'Source unavailable';
}

export function formatRelativeTime(iso: string, now = new Date()): string {
  const timestamp = new Date(iso).getTime();
  if (!Number.isFinite(timestamp)) return 'time unavailable';
  const minutes = Math.max(0, Math.round((now.getTime() - timestamp) / 60_000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

export function formatSpotTime(iso: string, options: Intl.DateTimeFormatOptions): string {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return 'Time unavailable';
  return new Intl.DateTimeFormat('en-US', { ...options, timeZone: SPOT_TIMEZONE }).format(date);
}

export function formatWindow(start: string, end: string): string {
  const startDate = new Date(start);
  const endDate = new Date(end);
  if (!Number.isFinite(startDate.getTime()) || !Number.isFinite(endDate.getTime())) return 'Time unavailable';
  const day = formatSpotTime(start, { weekday: 'short' });
  const startTime = formatSpotTime(start, { hour: 'numeric' });
  const endTime = formatSpotTime(end, { hour: 'numeric' });
  return `${day} ${startTime} to ${endTime}`;
}

export function tideState(bundle: SpotForecastBundle, at: Date): string {
  const points = bundle.tides?.curve ?? [];
  if (points.length === 0) return '-';
  let index = 0;
  let distance = Number.POSITIVE_INFINITY;
  points.forEach((point, pointIndex) => {
    const candidate = Math.abs(new Date(point.time).getTime() - at.getTime());
    if (candidate < distance) {
      index = pointIndex;
      distance = candidate;
    }
  });
  const before = points[Math.max(0, index - 1)];
  const after = points[Math.min(points.length - 1, index + 1)];
  if (!before || !after || before === after) return 'Current';
  const change = after.heightFt - before.heightFt;
  if (Math.abs(change) < 0.03) return 'Turning';
  return change > 0 ? 'Rising' : 'Falling';
}

export function displayValues(hour: HourlyForecast | null, waterTempC: number | null) {
  return {
    wave: formatWaveHeight(hour?.waveHeightM ?? null, 'imperial').replace('--', '-'),
    period: hour?.swellPrimary.periodS == null ? '-' : `${Math.round(hour.swellPrimary.periodS)} s`,
    wind: hour?.windSpeedMs == null
      ? '-'
      : `${formatWind(hour.windSpeedMs, 'imperial')} ${hour.windDirectionDeg == null ? '' : degToCompass(hour.windDirectionDeg)}`.trim(),
    water: formatTemp(waterTempC, 'imperial').replace('--', '-'),
  };
}

export function chartWave(heightM: number | null): number | null {
  return heightM == null ? null : roundHalf(mToFt(heightM));
}

export function chartWind(speedMs: number | null): number | null {
  return speedMs == null ? null : Number(msToKt(speedMs).toFixed(1));
}
