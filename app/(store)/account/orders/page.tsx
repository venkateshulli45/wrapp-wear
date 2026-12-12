import type { Metadata } from 'next';
import Link from 'next/link';
import { ProductImage } from '@/components/product-image';
import { requireCustomer } from '@/lib/customer-auth';
import { listCustomerOrders } from '@/lib/customers/orders';
import { customerProgress, CUSTOMER_STEPS } from '@/lib/customers/progress';
import { formatDateTime, formatINR } from '@/lib/format';

export const metadata: Metadata = { title: 'My orders' };

export default async function MyOrdersPage() {
  const customer = await requireCustomer('/account/orders');
  const orders = await listCustomerOrders(customer.id);
  return (
    <main className="mx-auto max-w-3xl px-4 py-6">
      <p className="mb-2 text-sm">
        <Link href="/account" className="text-muted-foreground hover:text-foreground">
          My account
        </Link>
      </p>
      <h1 className="mb-4 font-semibold text-2xl">My orders</h1>
      {orders.length === 0 ? (
        <div className="py-12 text-center">
          <p className="font-medium">No orders yet</p>
          <Link
            href="/products"
            className="mt-4 inline-block rounded-md bg-primary px-5 py-2.5 text-primary-foreground"
          >
            Start shopping
          </Link>
        </div>
      ) : (
        <ul className="divide-y rounded-xl border">
          {orders.map((row) => {
            const { step, notice } = customerProgress(row.status);
            return (
              <li key={row.orderNumber}>
                <Link href={`/account/orders/${row.orderNumber}`} className="flex gap-3 p-4 hover:bg-muted/50">
                  <div className="relative aspect-[3/4] w-14 shrink-0 overflow-hidden rounded bg-muted">
                    <ProductImage src={row.firstItemImage} alt="" sizes="56px" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-1 font-medium">
                      {row.firstItemName}
                      {row.itemCount > 1 ? ` and ${row.itemCount - 1} more` : ''}
                    </p>
                    <p className="text-sm">{notice ?? CUSTOMER_STEPS[step]}</p>
                    <p className="text-muted-foreground text-xs">
                      {row.orderNumber}, {formatDateTime(row.placedAt)}
                    </p>
                  </div>
                  <span className="text-sm tabular-nums">{formatINR(row.totalPaise)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
