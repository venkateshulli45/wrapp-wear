'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { saveCategory } from '@/app/(admin)/admin/(shell)/products/actions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';

type Row = { id?: string; name: string; isActive: boolean; sortOrder: number; products?: number };

export function CategoryEditor({ categories }: { categories: Row[] }) {
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>(categories);
  const [pending, startTransition] = useTransition();
  const update = (index: number, patch: Partial<Row>) =>
    setRows((current) => current.map((row, i) => (i === index ? { ...row, ...patch } : row)));

  function save(row: Row) {
    startTransition(async () => {
      const result = await saveCategory({
        id: row.id,
        name: row.name,
        isActive: row.isActive,
        sortOrder: row.sortOrder,
      });
      if (!result.ok) return void toast.error(result.error);
      toast.success(`Saved ${row.name}`);
      router.refresh();
    });
  }

  return (
    <div className="rounded-lg border bg-card">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b bg-muted/60 text-left text-xs">
            <th className="px-4 py-2 font-medium">Name</th>
            <th className="px-4 py-2 font-medium">Order</th>
            <th className="px-4 py-2 font-medium">Shown on store</th>
            <th className="px-4 py-2 font-medium">Products</th>
            <th className="px-4 py-2" />
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((row, index) => (
            <tr key={row.id ?? `new-${index}`}>
              <td className="px-4 py-2">
                <Input
                  aria-label="Category name"
                  value={row.name}
                  onChange={(e) => update(index, { name: e.target.value })}
                  className="h-8"
                />
              </td>
              <td className="px-4 py-2">
                <Input
                  aria-label="Order"
                  type="number"
                  value={row.sortOrder}
                  onChange={(e) => update(index, { sortOrder: Math.floor(Number(e.target.value) || 0) })}
                  className="h-8 w-20"
                />
              </td>
              <td className="px-4 py-2">
                <Switch
                  aria-label="Shown on store"
                  checked={row.isActive}
                  onCheckedChange={(checked) => update(index, { isActive: checked })}
                />
              </td>
              <td className="px-4 py-2 text-muted-foreground">{row.products ?? 0}</td>
              <td className="px-4 py-2 text-right">
                <Button size="sm" variant="outline" disabled={pending || !row.name.trim()} onClick={() => save(row)}>
                  Save
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="border-t p-3">
        <Button
          variant="outline"
          size="sm"
          onClick={() => setRows((current) => [...current, { name: '', isActive: true, sortOrder: current.length }])}
        >
          Add category
        </Button>
      </div>
    </div>
  );
}
