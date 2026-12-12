import type { Metadata } from 'next';
import Link from 'next/link';
import { OrderStatusBadge } from '@/components/admin/order-status-badge';
import { PageHeader } from '@/components/admin/page-header';
import { IntegrationStatus } from '@/components/admin/settings/integration-status';
import { requirePermission } from '@/lib/authz';
import { formatDateTime, formatINR } from '@/lib/format';
import { getAllIntegrationStates } from '@/lib/integrations/config';
import { INTEGRATION_DEFINITIONS } from '@/lib/integrations/definitions';
import { getOverviewStats, latestOrders } from '@/lib/overview';
import { can } from '@/lib/permissions';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'Overview' };

export default async function AdminOverviewPage() {
  const staff = await requirePermission('dashboard:view');
  const firstName = staff.name.split(' ')[0];
  const today = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date());

  if (!can(staff.role, 'orders:view')) {
    return (
      <>
        <PageHeader title={`Hello, ${firstName}`} description={today} />
        <section className="max-w-xl rounded-lg border bg-card p-6 text-sm">
          <h2 className="font-medium">Your catalog</h2>
          <p className="mt-2 text-muted-foreground">
            Add products with photos, sizes and stock, then publish them to the store.
          </p>
          <Link href="/admin/products" className="mt-3 inline-block text-primary hover:underline">
            Go to Products
          </Link>
        </section>
      </>
    );
  }

  const [stats, orders, integrations] = await Promise.all([
    getOverviewStats(),
    latestOrders(),
    can(staff.role, 'settings:integrations') ? getAllIntegrationStates() : Promise.resolve(null),
  ]);

  const queues = [
    { label: 'To pack', value: stats.toPack, href: '/admin/orders?group=to_pack', urgent: stats.toPack > 0 },
    { label: 'On the way', value: stats.inTransit, href: '/admin/orders?group=shipped' },
    {
      label: 'Returns to handle',
      value: stats.returnsPending,
      href: '/admin/orders?group=returns',
      urgent: stats.returnsPending > 0,
    },
    { label: 'Coming back (RTO)', value: stats.rto, href: '/admin/orders?group=rto', urgent: stats.rto > 0 },
  ];

  return (
    <>
      <PageHeader title={`Hello, ${firstName}`} description={today} />

      <section aria-label="Today" className="mb-6 grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,2fr)]">
        <div className="rounded-lg bg-sidebar p-6 text-sidebar-foreground">
          <p className="text-sm">Orders today</p>
          <p className="mt-1 font-semibold text-4xl text-white tabular-nums">{stats.ordersToday}</p>
          <p className="mt-4 text-sm">
            Worth <span className="font-medium text-white tabular-nums">{formatINR(stats.revenueTodayPaise)}</span>, not
            counting unpaid or cancelled orders.
          </p>
          <p className="mt-4 border-sidebar-border border-t pt-4 text-sm">
            {stats.codAwaiting.count === 0 ? (
              'No delivered COD orders are waiting for Delhivery’s payout.'
            ) : (
              <Link
                href="/admin/orders?group=delivered&paymentMethod=cod&paymentStatus=cod_pending"
                className="hover:text-white"
              >
                {stats.codAwaiting.count} delivered COD {stats.codAwaiting.count === 1 ? 'order' : 'orders'} worth{' '}
                <span className="font-medium text-white tabular-nums">{formatINR(stats.codAwaiting.paise)}</span> still
                to be paid out by Delhivery
              </Link>
            )}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {queues.map((queue) => (
            <Link
              key={queue.label}
              href={queue.href}
              className={cn(
                'flex flex-col justify-between rounded-lg border bg-card p-4 transition-colors hover:border-primary/50',
                queue.urgent && 'border-[var(--warning)]/40 bg-[var(--warning-soft)]',
              )}
            >
              <span className="text-muted-foreground text-sm">{queue.label}</span>
              <span className={cn('mt-2 font-semibold text-3xl tabular-nums', queue.urgent && 'text-[var(--warning)]')}>
                {queue.value}
              </span>
            </Link>
          ))}
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <section className="rounded-lg border bg-card">
          <div className="flex items-center justify-between border-b px-5 py-3">
            <h2 className="font-medium">Latest orders</h2>
            <Link href="/admin/orders?group=all" className="text-primary text-sm hover:underline">
              All orders
            </Link>
          </div>
          {orders.length === 0 ? (
            <p className="px-5 py-8 text-center text-muted-foreground text-sm">No orders yet.</p>
          ) : (
            <ul className="divide-y text-sm">
              {orders.map((row) => (
                <li key={row.id} className="flex items-center justify-between gap-4 px-5 py-2.5">
                  <div className="min-w-0">
                    <Link href={`/admin/orders/${row.id}`} className="font-medium hover:underline">
                      {row.orderNumber}
                    </Link>
                    <span className="block truncate text-muted-foreground text-xs">
                      {row.customerName}, {row.district}, {formatDateTime(row.placedAt)}
                    </span>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span className="tabular-nums">{formatINR(row.totalPaise)}</span>
                    <OrderStatusBadge status={row.status} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {integrations ? (
          <section className="h-fit rounded-lg border bg-card p-5">
            <h2 className="mb-3 font-medium">External apps</h2>
            <ul className="grid gap-3 text-sm">
              {integrations.map((state) => (
                <li key={state.provider} className="flex items-center justify-between gap-3">
                  <span>{INTEGRATION_DEFINITIONS[state.provider].name}</span>
                  <IntegrationStatus state={state} comingSoon={INTEGRATION_DEFINITIONS[state.provider].comingSoon} />
                </li>
              ))}
            </ul>
            <Link
              href="/admin/settings?tab=integrations"
              className="mt-4 inline-block text-primary text-sm hover:underline"
            >
              Manage external apps
            </Link>
          </section>
        ) : null}
      </div>
    </>
  );
}
