import { Download } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { OrderFiltersForm } from '@/components/admin/orders/order-filters';
import { OrdersTable } from '@/components/admin/orders/orders-table';
import { PageHeader } from '@/components/admin/page-header';
import { Button } from '@/components/ui/button';
import { requirePermission } from '@/lib/authz';
import { parseOrderFilters } from '@/lib/orders/filters';
import { listDistricts, listOrders, ORDERS_PAGE_SIZE } from '@/lib/orders/queries';
import { STATUS_GROUP_KEYS, STATUS_GROUP_LABELS } from '@/lib/orders/state';
import { can } from '@/lib/permissions';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'Orders' };

type Params = Record<string, string | string[] | undefined>;

function withParams(params: Params, changes: Record<string, string | undefined>) {
  const next = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...params, ...changes })) {
    if (key === 'page' || value === undefined || value === '') continue;
    next.set(key, Array.isArray(value) ? value[0] : value);
  }
  return next.toString();
}

export default async function OrdersPage({ searchParams }: { searchParams: Promise<Params> }) {
  const staff = await requirePermission('orders:view');
  const params = await searchParams;
  const filters = parseOrderFilters(params);
  const [{ rows, total, groupCounts }, districts] = await Promise.all([listOrders(filters), listDistricts()]);
  const exportQuery = withParams(params, {});

  return (
    <>
      <PageHeader
        title="Orders"
        description="Every order from payment to doorstep. Tabs show what needs doing next."
        actions={
          <Button asChild variant="outline">
            <a href={`/admin/orders/export${exportQuery ? `?${exportQuery}` : ''}`} download>
              <Download className="size-4" />
              Export CSV
            </a>
          </Button>
        }
      />
      <nav aria-label="Order status" className="mb-4 flex gap-1 overflow-x-auto border-b">
        {[...STATUS_GROUP_KEYS, 'all' as const].map((group) => {
          const active = filters.group === group;
          const label = group === 'all' ? 'All' : STATUS_GROUP_LABELS[group];
          return (
            <Link
              key={group}
              href={`/admin/orders?${withParams(params, { group })}`}
              aria-current={active ? 'page' : undefined}
              className={cn(
                '-mb-px flex shrink-0 items-center gap-2 border-b-2 px-3 py-2 text-sm',
                active
                  ? 'border-primary font-medium'
                  : 'border-transparent text-muted-foreground hover:text-foreground',
              )}
            >
              {label}
              {group !== 'all' ? (
                <span
                  className={cn(
                    'rounded-full px-1.5 text-xs tabular-nums',
                    group === 'to_pack' && groupCounts[group] > 0
                      ? 'bg-[var(--warning-soft)] text-[var(--warning)]'
                      : 'bg-muted text-muted-foreground',
                  )}
                >
                  {groupCounts[group]}
                </span>
              ) : null}
            </Link>
          );
        })}
      </nav>
      <div className="grid gap-4">
        <OrderFiltersForm filters={filters} districts={districts} />
        <OrdersTable
          rows={rows}
          total={total}
          page={filters.page}
          pageSize={ORDERS_PAGE_SIZE}
          searchParams={params}
          canUpdate={can(staff.role, 'orders:update')}
          emptyText={filters.q ? `No orders match “${filters.q}”.` : 'No orders here right now.'}
        />
      </div>
    </>
  );
}
