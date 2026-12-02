import type { HazardChip } from '@/lib/scope/types';

interface HazardChipsProps {
  hazards: HazardChip[];
}

const COLORS: Record<HazardChip['severity'], string> = {
  info: 'border-border bg-secondary text-muted-foreground',
  caution: 'border-border bg-secondary text-foreground',
  danger: 'border-border bg-secondary text-foreground',
};

export function HazardChips({ hazards }: HazardChipsProps) {
  if (hazards.length === 0) return null;
  return (
    <div className='flex flex-wrap gap-2' aria-label='Active surf hazards'>
      {hazards.map((hazard) => (
        <span
          key={hazard.id}
          className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${COLORS[hazard.severity]}`}
          title={hazard.message}
        >
          {hazard.event}
        </span>
      ))}
    </div>
  );
}
