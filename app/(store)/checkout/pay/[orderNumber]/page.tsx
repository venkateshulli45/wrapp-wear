import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { PayPanel } from '@/components/store/checkout/pay-panel';
import { findOwnOrder } from '@/lib/checkout/customer-order';
import { UNPAID_TIMEOUT_MINUTES } from '@/lib/checkout/release';
import { requireCustomer } from '@/lib/customer-auth';
import { formatINR } from '@/lib/format';

export const metadata: Metadata = { title: 'Payment' };

export default async function PayPage({
  params,
  searchParams,
}: {
  params: Promise<{ orderNumber: string }>;
  searchParams: Promise<{ retry?: string }>;
}) {
  const { orderNumber } = await params;
  const { retry } = await searchParams;
  const customer = await requireCustomer(`/checkout/pay/${orderNumber}`);
  const found = await findOwnOrder(customer.id, orderNumber);
  if (!found) notFound();
  if (found.status !== 'pending_payment') redirect(`/account/orders/${orderNumber}`);

  return (
    <main className="mx-auto max-w-md px-4 py-10">
      <h1 className="font-semibold text-2xl">Complete your payment</h1>
      <p className="mt-1 mb-6 text-muted-foreground text-sm">
        Order {found.orderNumber}, {formatINR(found.totalPaise)}. We keep your items for {UNPAID_TIMEOUT_MINUTES}{' '}
        minutes while you pay.
      </p>
      <PayPanel
        orderNumber={found.orderNumber}
        totalPaise={found.totalPaise}
        codAllowed={found.codAllowed}
        autoStart={!retry}
      />
    </main>
  );
}
