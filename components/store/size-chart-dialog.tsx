'use client';

import { Ruler } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';

export type SizeChartView = {
  name: string;
  unit: string;
  columns: string[];
  rows: Record<string, string>[];
  howToMeasure: string | null;
};

export function SizeChartDialog({ chart }: { chart: SizeChartView }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button type="button" className="flex items-center gap-1 font-medium text-primary text-sm hover:underline">
          <Ruler className="size-4" aria-hidden />
          Size chart
        </button>
      </DialogTrigger>
      <DialogContent className="store-theme max-w-lg">
        <DialogHeader>
          <DialogTitle>{chart.name}</DialogTitle>
          <DialogDescription>Measurements in {chart.unit === 'cm' ? 'centimetres' : 'inches'}.</DialogDescription>
        </DialogHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-sm tabular-nums">
            <thead>
              <tr className="bg-muted text-left">
                {chart.columns.map((column) => (
                  <th key={column} scope="col" className="px-3 py-2 font-medium">
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {chart.rows.map((row, index) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: chart rows have no ids
                <tr key={index}>
                  {chart.columns.map((column, i) => (
                    <td key={column} className={i === 0 ? 'px-3 py-2 font-medium' : 'px-3 py-2'}>
                      {row[column]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {chart.howToMeasure ? <p className="text-muted-foreground text-sm">{chart.howToMeasure}</p> : null}
      </DialogContent>
    </Dialog>
  );
}
