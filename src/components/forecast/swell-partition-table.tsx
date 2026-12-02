import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { degToCompass, formatWaveHeight } from '@/lib/utils/units';
import type { HourlyForecast, Provenance } from '@/types/forecast';
import { sourceFor, sourceLabel } from './format';

interface SwellPartitionTableProps {
  hour: HourlyForecast | null;
  provenance: Provenance[];
}

export function SwellPartitionTable({ hour, provenance }: SwellPartitionTableProps) {
  const rows = [
    { label: 'Primary swell', partition: hour?.swellPrimary },
    { label: 'Secondary swell', partition: hour?.swellSecondary },
    { label: 'Wind wave', partition: hour?.windWave },
  ];
  const source = sourceLabel(sourceFor(provenance, 'swell'));

  return (
    <section className='overflow-hidden rounded-xl border border-border bg-card' aria-labelledby='partitions-title'>
      <div className='border-b border-border px-5 py-4'>
        <h2 id='partitions-title' className='text-lg font-semibold text-foreground'>Swell partitions</h2>
        <p className='mt-1 text-xs text-muted-foreground'>Nearest model hour - {source}</p>
      </div>
      <Table>
        <TableHeader>
          <TableRow className='border-border hover:bg-transparent'>
            <TableHead className='px-5 text-muted-foreground'>Partition</TableHead>
            <TableHead className='text-muted-foreground'>Height</TableHead>
            <TableHead className='text-muted-foreground'>Period</TableHead>
            <TableHead className='pr-5 text-muted-foreground'>Direction</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(({ label, partition }) => (
            <TableRow key={label} className='border-border hover:bg-secondary'>
              <TableCell className='px-5 font-semibold text-foreground'>{label}</TableCell>
              <TableCell className='font-mono text-foreground'>{formatWaveHeight(partition?.heightM ?? null, 'imperial').replace('--', '-')}</TableCell>
              <TableCell className='font-mono text-foreground'>{partition?.periodS == null ? '-' : `${Math.round(partition.periodS)} s`}</TableCell>
              <TableCell className='pr-5 font-mono text-foreground'>{partition?.directionDeg == null ? '-' : degToCompass(partition.directionDeg)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </section>
  );
}
