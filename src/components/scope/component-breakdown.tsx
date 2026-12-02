import type { ComponentScores, ScopeWeights } from '@/lib/scope/types';

interface ComponentBreakdownProps {
  components: ComponentScores;
  weights?: ScopeWeights;
  showWeights?: boolean;
}

const LABELS: Array<keyof ComponentScores> = ['swell', 'wind', 'tide'];

export function ComponentBreakdown({ components, weights, showWeights = false }: ComponentBreakdownProps) {
  return (
    <div className='space-y-3' aria-label='Scope component scores'>
      {LABELS.map((key) => {
        const value = components[key];
        const width = value == null ? 0 : Math.max(0, Math.min(100, value));
        return (
          <div key={key}>
            <div className='mb-1.5 flex items-baseline justify-between gap-4 text-xs'>
              <span className='font-semibold text-muted-foreground'>
                {key}{showWeights && weights ? ` ${Math.round(weights[key] * 100)}%` : ''}
              </span>
              <span className='font-mono text-foreground'>{value == null ? '-' : Math.round(value)}</span>
            </div>
            <div className='h-1.5 overflow-hidden rounded-full bg-secondary'>
              <div className='h-full rounded-full bg-primary' style={{ width: `${width}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}
