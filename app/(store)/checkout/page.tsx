import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { CheckoutForm } from '@/components/store/checkout/checkout-form';
import { listAddresses } from '@/lib/addresses/core';
import { describeLines, getCart } from '@/lib/cart/core';
import type { OrderSource } from '@/lib/checkout/place-order';
import { requireCustomer } from '@/lib/customer-auth';
import { getIntegrationCredentials } from '@/lib/integrations/config';
import { computeTotals } from '@/lib/pricing';
import { getSetting } from '@/lib/settings';

export const metadata: Metadata = { title: 'Checkout' };

export default async function CheckoutPage({
  searchParams,
}: {
  searchParams: Promise<{ buy?: string; qty?: string }>;
}) {
  const { buy, qty } = await searchParams;
  const quantity = Math.max(1, Math.min(10, Math.floor(Number(qty) || 1)));
  const customer = await requireCustomer(buy ? `/checkout?buy=${encodeURIComponent(buy)}` : '/checkout');
  const source: OrderSource = buy ? { kind: 'buy_now', variantId: buy, quantity } : { kind: 'cart' };

  const [lines, addresses, cod, prepaidDiscount, cashfree] = await Promise.all([
    source.kind === 'buy_now'
      ? describeLines([{ variantId: source.variantId, quantity: source.quantity }])
      : getCart(customer.id),
    listAddresses(customer.id),
    getSetting('store.cod'),
    getSetting('store.prepaid_discount'),
    getIntegrationCredentials('cashfree'),
  ]);
  if (lines.length === 0) redirect('/cart');

  const priced = lines.map((line) => ({ unitPricePaise: line.unitPricePaise, quantity: line.quantity }));
  const totals = {
    cod: computeTotals({ lines: priced, paymentMethod: 'cod', cod, prepaidDiscount }),
    prepaid: computeTotals({ lines: priced, paymentMethod: 'prepaid', cod, prepaidDiscount }),
  };

  return (
    <main className="mx-auto max-w-6xl px-4 py-6">
      <h1 className="mb-4 font-semibold text-2xl">Checkout</h1>
      <CheckoutForm
        customer={customer}
        addresses={addresses}
        lines={lines}
        source={source}
        totals={totals}
        onlineAvailable={Boolean(cashfree)}
        prepaidDiscountPercent={prepaidDiscount.enabled ? prepaidDiscount.percent : 0}
      />
    </main>
  );
}
