import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AddNoteForm, OrderActions } from '@/components/admin/orders/order-actions';
import { OrderTimeline } from '@/components/admin/orders/order-timeline';
import { OrderStatusBadge } from '@/components/admin/order-status-badge';
import { PageHeader } from '@/components/admin/page-header';
import { StatusBadge } from '@/components/admin/status-badge';
import { requirePermission } from '@/lib/authz';
import { formatDateTime, formatINR } from '@/lib/format';
import { getOrderDetail } from '@/lib/orders/queries';
import { can } from '@/lib/permissions';

export const metadata: Metadata = { title: 'Order' };

const PAYMENT_STATUS_LABELS: Record<string, string> = {
  pending: 'Awaiting payment',
  paid: 'Paid online',
  failed: 'Payment failed',
  refunded: 'Refunded',
  partially_refunded: 'Partly refunded',
  cod_pending: 'Cash to collect on delivery',
  cod_collected: 'Cash collected',
};

const RETURN_LABELS: Record<string, string> = {
  requested: 'Return requested',
  approved: 'Return approved',
  rejected: 'Return rejected',
  pickup_scheduled: 'Pickup scheduled',
  picked_up: 'Picked up',
  received: 'Received at the shop',
  refunded: 'Refunded',
};

export default async function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const staff = await requirePermission('orders:view');
  const { id } = await params;
  const order = await getOrderDetail(id);
  if (!order) notFound();
  const address = order.shippingAddress;
  const canUpdate = can(staff.role, 'orders:update');

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href="/admin/orders" className="text-muted-foreground hover:text-foreground">
          Orders
        </Link>
      </p>
      <PageHeader
        title={order.orderNumber}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <OrderStatusBadge status={order.status} />
            <span>Placed {formatDateTime(order.placedAt)}</span>
          </span>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid content-start gap-6">
          {canUpdate ? (
            <section className="rounded-lg border bg-card p-5">
              <h2 className="mb-3 font-medium">Next step</h2>
              <OrderActions
                orderId={order.id}
                orderNumber={order.orderNumber}
                status={order.status}
                paymentMethod={order.paymentMethod}
              />
            </section>
          ) : null}

          <section className="rounded-lg border bg-card">
            <h2 className="border-b px-5 py-3 font-medium">Items</h2>
            <ul className="divide-y">
              {order.items.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-4 px-5 py-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium">{item.productName}</p>
                    <p className="text-muted-foreground text-xs">
                      Size {item.size}, SKU {item.sku}
                    </p>
                  </div>
                  <div className="shrink-0 text-right tabular-nums">
                    <p>{formatINR(item.lineTotalPaise)}</p>
                    <p className="text-muted-foreground text-xs">
                      {item.quantity} × {formatINR(item.unitPricePaise)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
            <dl className="grid gap-1 border-t px-5 py-3 text-sm tabular-nums">
              <Amount label="Subtotal" paise={order.subtotalPaise} />
              {order.discountPaise ? <Amount label="Discount" paise={-order.discountPaise} /> : null}
              {order.shippingPaise ? <Amount label="Shipping" paise={order.shippingPaise} /> : null}
              {order.codFeePaise ? <Amount label="COD charge" paise={order.codFeePaise} /> : null}
              <div className="flex justify-between pt-1 font-semibold">
                <dt>Total</dt>
                <dd>{formatINR(order.totalPaise)}</dd>
              </div>
            </dl>
          </section>

          <section className="rounded-lg border bg-card p-5">
            <h2 className="mb-4 font-medium">Tracking</h2>
            <OrderTimeline entries={order.timeline} placedAt={order.placedAt} />
          </section>

          <section className="rounded-lg border bg-card p-5">
            <h2 className="mb-3 font-medium">Team notes</h2>
            {order.internalNotes ? (
              <ul className="mb-3 grid gap-1.5 text-sm">
                {order.internalNotes.split('\n').map((line, index) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: notes are append-only lines
                  <li key={index}>{line}</li>
                ))}
              </ul>
            ) : (
              <p className="mb-3 text-muted-foreground text-sm">No notes yet.</p>
            )}
            {canUpdate ? <AddNoteForm orderId={order.id} /> : null}
          </section>
        </div>

        <aside className="grid content-start gap-4">
          <section className="rounded-lg border bg-card p-5 text-sm">
            <h2 className="mb-3 font-medium">Customer</h2>
            <p className="font-medium">
              <Link href={`/admin/users/${order.userId}`} className="hover:underline">
                {order.customerName}
              </Link>
            </p>
            <p>
              <a href={`tel:${order.customerPhone}`} className="text-primary hover:underline">
                {order.customerPhone}
              </a>
            </p>
            <p className="text-muted-foreground [overflow-wrap:anywhere]">{order.customerEmail}</p>
            <h3 className="mt-4 mb-1 font-medium">Deliver to</h3>
            <address className="text-muted-foreground not-italic leading-relaxed">
              {address.fullName}
              <br />
              {address.line1}
              {address.line2 ? (
                <>
                  <br />
                  {address.line2}
                </>
              ) : null}
              {address.landmark ? (
                <>
                  <br />
                  Near {address.landmark}
                </>
              ) : null}
              <br />
              {address.city}, {address.district}
              <br />
              {address.state} {address.pincode}
            </address>
            {order.zone ? <p className="mt-2 text-xs">Delhivery zone {order.zone}</p> : null}
          </section>

          <section className="rounded-lg border bg-card p-5 text-sm">
            <h2 className="mb-3 font-medium">Payment</h2>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge tone={order.paymentMethod === 'cod' ? 'neutral' : 'muted'}>
                {order.paymentMethod === 'cod' ? 'Cash on delivery' : 'Online'}
              </StatusBadge>
              <span>{PAYMENT_STATUS_LABELS[order.paymentStatus] ?? order.paymentStatus}</span>
            </div>
            {order.payments.map((row) => (
              <p key={row.id} className="mt-2 text-muted-foreground text-xs [overflow-wrap:anywhere]">
                Cashfree {row.providerPaymentId ?? row.providerOrderId ?? ''} ({row.status})
              </p>
            ))}
            {order.refunds.map((row) => (
              <p key={row.id} className="mt-2 text-xs">
                Refund {formatINR(row.amountPaise)}, {row.status}
              </p>
            ))}
          </section>

          <section className="rounded-lg border bg-card p-5 text-sm">
            <h2 className="mb-3 font-medium">Shipment</h2>
            {order.shipments.length === 0 ? (
              <p className="text-muted-foreground">Not shipped yet.</p>
            ) : (
              order.shipments.map((row) => (
                <div key={row.id} className="grid gap-0.5 [&+&]:mt-3 [&+&]:border-t [&+&]:pt-3">
                  <p className="font-medium">
                    {row.direction === 'return'
                      ? 'Return pickup'
                      : row.carrier === 'local'
                        ? 'Local delivery'
                        : 'Delhivery'}
                  </p>
                  {row.awb ? <p>AWB {row.awb}</p> : null}
                  <p className="text-muted-foreground">
                    {row.lastScanStatus ?? row.status}
                    {row.lastScanLocation ? `, ${row.lastScanLocation}` : ''}
                  </p>
                  {row.codAmountPaise ? (
                    <p className="text-xs">Collect {formatINR(row.codAmountPaise)} in cash</p>
                  ) : null}
                </div>
              ))
            )}
          </section>

          {order.returns.length > 0 ? (
            <section className="rounded-lg border bg-card p-5 text-sm">
              <h2 className="mb-3 font-medium">Returns</h2>
              {order.returns.map((row) => (
                <div key={row.id} className="grid gap-0.5">
                  <StatusBadge tone={row.status === 'refunded' ? 'success' : 'action'} className="w-fit">
                    {RETURN_LABELS[row.status] ?? row.status}
                  </StatusBadge>
                  <p className="mt-1">{row.reason}</p>
                  <p className="text-muted-foreground text-xs">{formatDateTime(row.createdAt)}</p>
                </div>
              ))}
            </section>
          ) : null}
        </aside>
      </div>
    </>
  );
}

function Amount({ label, paise }: { label: string; paise: number }) {
  return (
    <div className="flex justify-between text-muted-foreground">
      <dt>{label}</dt>
      <dd>{paise < 0 ? `−${formatINR(-paise)}` : formatINR(paise)}</dd>
    </div>
  );
}
