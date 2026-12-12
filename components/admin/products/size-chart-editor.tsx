'use client';

import { Plus, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { saveSizeChart } from '@/app/(admin)/admin/(shell)/products/actions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { NEW_SIZE_CHART, type SizeChartValue } from '@/lib/catalog/defaults';

export function SizeChartEditor({ initial }: { initial: SizeChartValue }) {
  const router = useRouter();
  const [chart, setChart] = useState<SizeChartValue>(initial);
  const [pending, startTransition] = useTransition();
  const set = (patch: Partial<SizeChartValue>) => setChart((current) => ({ ...current, ...patch }));

  function renameColumn(index: number, name: string) {
    const old = chart.columns[index];
    set({
      columns: chart.columns.map((column, i) => (i === index ? name : column)),
      rows: chart.rows.map((row) => {
        const { [old]: value, ...rest } = row;
        return { ...rest, [name]: value ?? '' };
      }),
    });
  }

  function save() {
    startTransition(async () => {
      const result = await saveSizeChart(chart);
      if (!result.ok) return void toast.error(result.error);
      toast.success('Size chart saved');
      if (!chart.id) setChart(NEW_SIZE_CHART);
      router.refresh();
    });
  }

  return (
    <section className="grid gap-4 rounded-lg border bg-card p-5">
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_10rem]">
        <div className="grid gap-2">
          <Label htmlFor={`chart-name-${chart.id ?? 'new'}`}>Chart name</Label>
          <Input
            id={`chart-name-${chart.id ?? 'new'}`}
            value={chart.name}
            onChange={(e) => set({ name: e.target.value })}
            placeholder="Men's shirts, regular fit"
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`chart-unit-${chart.id ?? 'new'}`}>Unit</Label>
          <select
            id={`chart-unit-${chart.id ?? 'new'}`}
            value={chart.unit}
            onChange={(e) => set({ unit: e.target.value as 'in' | 'cm' })}
            className="h-9 rounded-md border border-input bg-card px-2 text-sm"
          >
            <option value="in">Inches</option>
            <option value="cm">Centimetres</option>
          </select>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="text-sm">
          <thead>
            <tr>
              {chart.columns.map((column, index) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: columns are edited in place
                <th key={index} className="p-1">
                  <Input
                    aria-label={`Column ${index + 1} name`}
                    value={column}
                    onChange={(e) => renameColumn(index, e.target.value)}
                    className="h-8 w-28 font-medium"
                  />
                </th>
              ))}
              <th className="p-1">
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label="Add column"
                  onClick={() => set({ columns: [...chart.columns, `Column ${chart.columns.length + 1}`] })}
                >
                  <Plus className="size-4" />
                </Button>
              </th>
            </tr>
          </thead>
          <tbody>
            {chart.rows.map((row, rowIndex) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: rows are edited in place
              <tr key={rowIndex}>
                {chart.columns.map((column) => (
                  <td key={column} className="p-1">
                    <Input
                      aria-label={`${column} for row ${rowIndex + 1}`}
                      value={row[column] ?? ''}
                      onChange={(e) =>
                        set({
                          rows: chart.rows.map((r, i) => (i === rowIndex ? { ...r, [column]: e.target.value } : r)),
                        })
                      }
                      className="h-8 w-28"
                    />
                  </td>
                ))}
                <td className="p-1">
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label="Remove row"
                    onClick={() => set({ rows: chart.rows.filter((_, i) => i !== rowIndex) })}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <Button size="sm" variant="outline" className="mt-2" onClick={() => set({ rows: [...chart.rows, {}] })}>
          Add row
        </Button>
      </div>
      <div className="grid gap-2">
        <Label htmlFor={`chart-measure-${chart.id ?? 'new'}`}>How to measure</Label>
        <Textarea
          id={`chart-measure-${chart.id ?? 'new'}`}
          rows={2}
          value={chart.howToMeasure}
          onChange={(e) => set({ howToMeasure: e.target.value })}
          placeholder="Measure around the fullest part of the chest."
        />
      </div>
      <div className="flex justify-end">
        <Button onClick={save} disabled={pending}>
          {pending ? 'Saving…' : chart.id ? 'Save chart' : 'Create chart'}
        </Button>
      </div>
    </section>
  );
}
