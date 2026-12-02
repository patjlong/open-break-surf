import type { ConfidenceResult } from '@/lib/scope/types';

interface ConfidenceBadgeProps {
  confidence: ConfidenceResult;
}

const COLORS: Record<ConfidenceResult['level'], string> = {
  high: 'border-border bg-secondary text-muted-foreground',
  medium: 'border-border bg-secondary text-foreground',
  low: 'border-border bg-secondary text-foreground',
};

export function ConfidenceBadge({ confidence }: ConfidenceBadgeProps) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold ${COLORS[confidence.level]}`}
      title={confidence.reasons.join(' ')}
    >
      {confidence.level} confidence - {Math.round(confidence.pct)}%
    </span>
  );
}
