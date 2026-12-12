'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { bulkMarkPacked } from '@/app/(admin)/admin/(shell)/orders/actions';
import { type SearchParams, TablePagination } from '@/components/admin/data-table';
import { OrderStatusBadge } from '@/components/admin/order-status-badge';
import { StatusBadge } from '@/components/admin/status-badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatDateTime, formatINR } from '@/lib/format';
import type { OrderStatus } from '@/lib/orders/state';

export type OrderRowView = {
  id: string;
  orderNumber: string;
  placedAt: Date;
  customerName: string;
  customerPhone: string;
  district: string;
  zone: 'A' | 'B' | null;
  itemsCount: number;
  totalPaise: number;
  paymentMethod: 'prepaid' | 'cod';
  paymentStatus: string;
  status: OrderStatus;
  awb: string | null;
  carrier: string | null;
  lastScanStatus: string | null;
};

export function OrdersTable({
  rows,
  total,
  page,
  pageSize,
  searchParams,
  canUpdate,
  emptyText,
}: {
  rows: OrderRowView[];
  total: number;
  page: number;
  pageSize: number;
  searchParams: SearchParams;
  canUpdate: boolean;
  emptyText: string;
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [pending, startTransition] = useTransition();
  const packable = rows.filter((row) => row.status === 'confirmed');
  const allSelected = packable.length > 0 && packable.every((row) => selected.has(row.id));

  function toggle(id: string, checked: boolean) {
    setSelected((current) => {
      const next = new Set(current);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function packSelected() {
    startTransition(async () => {
      const result = await bulkMarkPacked({ orderIds: [...selected] });
      if (!result.ok) return void toast.error(result.error);
      const { packed, skipped } = result.data;
      if (packed) toast.success(`${packed} ${packed === 1 ? 'order' : 'orders'} marked packed`);
      for (const skip of skipped) toast.warning(`${skip.orderNumber}: ${skip.reason}`);
      setSelected(new Set());
      router.refresh();
    });
  }

  return (
    <div className="overflow-hidden rounded-lg border bg-card">
      {canUpdate && selected.size > 0 ? (
        <div className="flex items-center justify-between gap-3 border-b bg-accent px-4 py-2 text-accent-foreground text-sm">
          <span>{selected.size} selected</span>
          <div className="flex gap-2">
            <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
              Clear
            </Button>
            <Button size="sm" disabled={pending} onClick={packSelected}>
              {pending ? 'Marking…' : `Mark ${selected.size} packed`}
            </Button>
          </div>
        </div>
      ) : null}
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/60 hover:bg-muted/60">
            {canUpdate ? (
              <TableHead className="h-9 w-10">
                <Checkbox
                  aria-label="Select all confirmed orders on this page"
                  checked={allSelected}
                  disabled={packable.length === 0}
                  onCheckedChange={(checked) =>
                    setSelected(checked ? new Set(packable.map((row) => row.id)) : new Set())
                  }
                />
              </TableHead>
            ) : null}
            <TableHead className="h-9 text-xs">Order</TableHead>
            <TableHead className="h-9 text-xs">Customer</TableHead>
            <TableHead className="h-9 text-xs">Deliver to</TableHead>
            <TableHead className="h-9 text-right text-xs">Total</TableHead>
            <TableHead className="h-9 text-xs">Payment</TableHead>
            <TableHead className="h-9 text-xs">Status</TableHead>
            <TableHead className="h-9 text-xs">Tracking</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length === 0 ? (
            <TableRow>
              <TableCell colSpan={canUpdate ? 8 : 7} className="py-10 text-center text-muted-foreground">
                {emptyText}
              </TableCell>
            </TableRow>
          ) : (
            rows.map((row) => (
              <TableRow key={row.id} data-state={selected.has(row.id) ? 'selected' : undefined}>
                {canUpdate ? (
                  <TableCell className="py-2.5">
                    {row.status === 'confirmed' ? (
                      <Checkbox
                        aria-label={`Select ${row.orderNumber}`}
                        checked={selected.has(row.id)}
                        onCheckedChange={(checked) => toggle(row.id, checked === true)}
                      />
                    ) : null}
                  </TableCell>
                ) : null}
                <TableCell className="py-2.5">
                  <Link href={`/admin/orders/${row.id}`} className="font-medium hover:underline">
                    {row.orderNumber}
                  </Link>
                  <span className="block text-muted-foreground text-xs">{formatDateTime(row.placedAt)}</span>
                </TableCell>
                <TableCell className="py-2.5">
                  {row.customerName}
                  <span className="block text-muted-foreground text-xs">{row.customerPhone}</span>
                </TableCell>
                <TableCell className="py-2.5">
                  {row.district}
                  <span className="block text-muted-foreground text-xs">
                    {row.zone ? `Zone ${row.zone}` : ''}
                    {row.itemsCount
                      ? `${row.zone ? ', ' : ''}${row.itemsCount} ${row.itemsCount === 1 ? 'item' : 'items'}`
                      : ''}
                  </span>
                </TableCell>
                <TableCell className="py-2.5 text-right">{formatINR(row.totalPaise)}</TableCell>
                <TableCell className="py-2.5">
                  {row.paymentMethod === 'cod' ? (
                    <StatusBadge tone="neutral">COD</StatusBadge>
                  ) : (
                    <StatusBadge tone="muted">Online</StatusBadge>
                  )}
                </TableCell>
                <TableCell className="py-2.5">
                  <OrderStatusBadge status={row.status} />
                </TableCell>
                <TableCell className="py-2.5 text-xs">
                  {row.awb ? (
                    <span className="block">{row.awb}</span>
                  ) : row.carrier === 'local' ? (
                    <span className="block">Local delivery</span>
                  ) : null}
                  {row.lastScanStatus ? (
                    <span className="block text-muted-foreground">{row.lastScanStatus}</span>
                  ) : null}
                  {!row.awb && row.carrier !== 'local' && !row.lastScanStatus ? (
                    <span className="text-muted-foreground">—</span>
                  ) : null}
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
      <TablePagination
        total={total}
        page={page}
        pageSize={pageSize}
        basePath="/admin/orders"
        searchParams={searchParams}
      />
    </div>
  );
}
