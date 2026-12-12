import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { PayPanel } from '@/components/store/checkout/pay-panel';
import { findOwnOrder } from '@/lib/checkout/customer-order';
import { requireCustomer } from '@/lib/customer-auth';
import { getIntegrationCredentials } from '@/lib/integrations/config';
import { fetchCashfreeOrderStatus } from '@/lib/payments/cashfree-pg';
import { confirmPaidOrderCore, latestProviderOrderId } from '@/lib/payments/confirm';

export const metadata: Metadata = { title: 'Payment status' };

/** Cashfree sends the shopper back here; we ask Cashfree directly whether it was paid. */
export default async function PaymentReturnPage({ searchParams }: { searchParams: Promise<{ order?: string }> }) {
  const { order: orderNumber = '' } = await searchParams;
  const customer = await requireCustomer(`/checkout/return?order=${encodeURIComponent(orderNumber)}`);
  const found = await findOwnOrder(customer.id, orderNumber);
  if (!found) notFound();

  if (found.status === 'pending_payment') {
    const [providerOrderId, creds] = await Promise.all([
      latestProviderOrderId(found.id),
      getIntegrationCredentials('cashfree'),
    ]);
    if (providerOrderId && creds && (await fetchCashfreeOrderStatus(creds, providerOrderId)) === 'PAID') {
      await confirmPaidOrderCore(providerOrderId, { via: 'return' });
      redirect(`/account/orders/${orderNumber}?placed=1`);
    }
  } else {
    redirect(`/account/orders/${orderNumber}${found.paymentStatus === 'paid' ? '?placed=1' : ''}`);
  }

  return (
    <main className="mx-auto max-w-md px-4 py-10">
      <h1 className="font-semibold text-2xl">Payment not completed</h1>
      <p className="mt-1 mb-6 text-muted-foreground text-sm">
        No money was taken for order {found.orderNumber}. If it was, it shows here within a few minutes and you don’t
        need to pay again.
      </p>
      <PayPanel
        orderNumber={found.orderNumber}
        totalPaise={found.totalPaise}
        codAllowed={found.codAllowed}
        autoStart={false}
      />
      <p className="mt-6 text-center text-sm">
        <Link href="/account/orders" className="text-primary hover:underline">
          See my orders
        </Link>
      </p>
    </main>
  );
}
