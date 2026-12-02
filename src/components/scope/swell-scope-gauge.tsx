interface SwellScopeGaugeProps {
  score: number;
  size?: 'card' | 'hero';
}

export function SwellScopeGauge({ score, size = 'card' }: SwellScopeGaugeProps) {
  const safeScore = Number.isFinite(score) ? Math.max(0, Math.min(100, score)) : 0;
  const radius = 72;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - safeScore / 100);
  const dimension = size === 'hero' ? 'h-52 w-52' : 'h-44 w-44';

  return (
    <div className={`relative ${dimension} shrink-0`} aria-label={`Swell Scope score ${Math.round(safeScore)} out of 100`}>
      <svg viewBox='0 0 180 180' className='h-full w-full -rotate-90' role='img' aria-hidden='true'>
        <circle cx='90' cy='90' r={radius} fill='none' stroke='var(--border)' strokeWidth='10' />
        <circle
          cx='90'
          cy='90'
          r={radius}
          fill='none'
          stroke='var(--primary)'
          strokeLinecap='round'
          strokeWidth='10'
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
        />
        <circle cx='90' cy='18' r='3' fill='var(--primary)' />
      </svg>
      <div className='absolute inset-0 flex flex-col items-center justify-center'>
        <span className='font-mono text-5xl font-semibold tracking-[-0.07em] text-foreground'>{Math.round(safeScore)}</span>
        <span className='mt-1 text-[10px] font-semibold text-muted-foreground'>Scope</span>
      </div>
    </div>
  );
}
