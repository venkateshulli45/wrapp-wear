import { ProductImage } from '@/components/product-image';
import { OrderProgress } from '@/components/store/order-progress';
import type { CustomerOrder } from '@/lib/customers/orders';
import { formatDateTime, formatINR } from '@/lib/format';
import { formatMobile } from '@/lib/phone';

/** The order as a shopper sees it (My orders and Track Order). */
export function OrderView({ order, actions }: { order: CustomerOrder; actions?: React.ReactNode }) {
  const address = order.shippingAddress;
  return (
    <div className="grid gap-5">
      <section className="rounded-xl border p-5">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-semibold">Order {order.orderNumber}</h2>
          <span className="text-muted-foreground text-sm">Placed {formatDateTime(order.placedAt)}</span>
        </div>
        <OrderProgress status={order.status} history={order.history} />
        {order.shipment ? (
          <p className="mt-4 text-sm">
            {order.shipment.carrier === 'local'
              ? 'Out with our own delivery partner in Visakhapatnam.'
              : `Delhivery tracking number ${order.shipment.awb ?? ''}.`}
            {order.shipment.lastScanStatus
              ? ` Latest: ${order.shipment.lastScanStatus}${order.shipment.lastScanLocation ? `, ${order.shipment.lastScanLocation}` : ''}.`
              : ''}
          </p>
        ) : null}
        {order.cancelReason && order.status === 'cancelled' ? (
          <p className="mt-3 text-muted-foreground text-sm">Reason: {order.cancelReason}</p>
        ) : null}
        {actions ? <div className="mt-4">{actions}</div> : null}
      </section>

      <section className="rounded-xl border">
        <h2 className="border-b px-5 py-3 font-semibold">Items</h2>
        <ul className="divide-y">
          {order.items.map((item) => (
            <li key={item.id} className="flex gap-3 px-5 py-3">
              <div className="relative aspect-[3/4] w-14 shrink-0 overflow-hidden rounded bg-muted">
                <ProductImage src={item.imageUrl} alt={item.productName} sizes="56px" />
              </div>
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-medium">{item.productName}</p>
                <p className="text-muted-foreground">
                  Size {item.size} × {item.quantity}
                </p>
              </div>
              <span className="text-sm tabular-nums">{formatINR(item.lineTotalPaise)}</span>
            </li>
          ))}
        </ul>
        <dl className="grid gap-1 border-t px-5 py-3 text-sm tabular-nums">
          <div className="flex justify-between text-muted-foreground">
            <dt>Items</dt>
            <dd>{formatINR(order.subtotalPaise)}</dd>
          </div>
          {order.discountPaise > 0 ? (
            <div className="flex justify-between text-[var(--deal)]">
              <dt>Online payment discount</dt>
              <dd>− {formatINR(order.discountPaise)}</dd>
            </div>
          ) : null}
          {order.codFeePaise > 0 ? (
            <div className="flex justify-between text-muted-foreground">
              <dt>Cash on delivery charge</dt>
              <dd>{formatINR(order.codFeePaise)}</dd>
            </div>
          ) : null}
          <div className="flex justify-between pt-1 font-semibold">
            <dt>
              {order.paymentMethod === 'cod'
                ? order.paymentStatus === 'cod_collected'
                  ? 'Paid in cash'
                  : 'To pay on delivery'
                : order.paymentStatus === 'paid'
                  ? 'Paid online'
                  : 'To pay'}
            </dt>
            <dd>{formatINR(order.totalPaise)}</dd>
          </div>
        </dl>
      </section>

      <section className="rounded-xl border p-5 text-sm">
        <h2 className="mb-2 font-semibold">Delivering to</h2>
        <p className="font-medium">
          {address.fullName}{' '}
          <span className="ml-1 font-normal text-muted-foreground">{formatMobile(address.phone)}</span>
        </p>
        <p className="text-muted-foreground">
          {address.line1}
          {address.line2 ? `, ${address.line2}` : ''}
          {address.landmark ? `, near ${address.landmark}` : ''}, {address.city}, {address.district} {address.pincode}
        </p>
      </section>
    </div>
  );
}
