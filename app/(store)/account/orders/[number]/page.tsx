import { CircleCheck } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CancelOrderButton } from '@/components/store/cancel-order-button';
import { OrderView } from '@/components/store/order-view';
import { requireCustomer } from '@/lib/customer-auth';
import { getCustomerOrder } from '@/lib/customers/orders';

export const metadata: Metadata = { title: 'Order details' };

export default async function OrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ number: string }>;
  searchParams: Promise<{ placed?: string }>;
}) {
  const { number } = await params;
  const { placed } = await searchParams;
  const customer = await requireCustomer(`/account/orders/${number}`);
  const found = await getCustomerOrder(customer.id, number);
  if (!found) notFound();
  const cancellable = found.status === 'confirmed' || found.status === 'pending_payment';

  return (
    <main className="mx-auto max-w-3xl px-4 py-6">
      <p className="mb-2 text-sm">
        <Link href="/account/orders" className="text-muted-foreground hover:text-foreground">
          My orders
        </Link>
      </p>
      {placed ? (
        <div role="status" className="mb-5 flex items-start gap-3 rounded-xl bg-[var(--deal)] p-4 text-white">
          <CircleCheck className="mt-0.5 size-6 shrink-0" aria-hidden />
          <div>
            <p className="font-semibold">Order placed. Thank you!</p>
            <p className="text-sm text-white/90">
              Order number {found.orderNumber}. We’ll pack it soon and you can follow it here or from Track Order.
            </p>
          </div>
        </div>
      ) : null}
      <OrderView
        order={found}
        actions={
          <div className="flex flex-wrap gap-2">
            {found.status === 'pending_payment' ? (
              <Link
                href={`/checkout/pay/${found.orderNumber}?retry=1`}
                className="rounded-md bg-[var(--buy)] px-4 py-2 font-medium text-[var(--buy-foreground)] text-sm"
              >
                Complete payment
              </Link>
            ) : null}
            {cancellable ? (
              <CancelOrderButton orderNumber={found.orderNumber} paidOnline={found.paymentStatus === 'paid'} />
            ) : null}
          </div>
        }
      />
    </main>
  );
}
