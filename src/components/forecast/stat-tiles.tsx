interface ForecastStat {
  label: string;
  value: string;
  source: string;
}

interface StatTilesProps {
  stats: ForecastStat[];
}

export function StatTiles({ stats }: StatTilesProps) {
  return (
    <dl className='grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-secondary sm:grid-cols-5'>
      {stats.map((stat) => (
        <div key={stat.label} className='min-w-0 bg-card px-3 py-3'>
          <dt className='text-[10px] font-semibold text-muted-foreground'>{stat.label}</dt>
          <dd className='mt-1 font-mono text-base font-semibold text-foreground'>{stat.value}</dd>
          <dd className='mt-1 truncate text-[10px] text-muted-foreground' title={stat.source}>{stat.source}</dd>
        </div>
      ))}
    </dl>
  );
}
