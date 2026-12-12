'use client';

import { Banknote, CreditCard } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { placeOrder } from '@/app/(store)/checkout/actions';
import { useCart } from '@/components/store/cart/cart-provider';
import { ProductImage } from '@/components/product-image';
import { AddressForm, AddressSummary, emptyAddress } from '@/components/store/address-form';
import type { SavedAddress } from '@/lib/addresses/core';
import type { CartLine } from '@/lib/cart/core';
import type { OrderSource } from '@/lib/checkout/place-order';
import { formatINR } from '@/lib/format';
import type { OrderTotals } from '@/lib/pricing';
import { cn } from '@/lib/utils';

export function CheckoutForm({
  customer,
  addresses,
  lines,
  source,
  totals,
  onlineAvailable,
  prepaidDiscountPercent,
}: {
  customer: { name: string; phoneNumber: string | null };
  addresses: SavedAddress[];
  lines: CartLine[];
  source: OrderSource;
  totals: { cod: OrderTotals; prepaid: OrderTotals };
  onlineAvailable: boolean;
  prepaidDiscountPercent: number;
}) {
  const router = useRouter();
  const cart = useCart();
  const [addressId, setAddressId] = useState<string | null>(addresses[0]?.id ?? null);
  const [adding, setAdding] = useState(addresses.length === 0);
  const codAllowed = totals.cod.codAllowed;
  const [method, setMethod] = useState<'cod' | 'prepaid' | null>(
    onlineAvailable ? 'prepaid' : codAllowed ? 'cod' : null,
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const chosen = method ? totals[method] : totals.cod;
  const unavailable = lines.filter((line) => !line.available || line.quantity > line.stockQty);

  function submit() {
    if (!addressId) return setError('Add a delivery address first.');
    if (!method) return setError('Choose how you’d like to pay.');
    setError(null);
    startTransition(async () => {
      const result = await placeOrder({ addressId, paymentMethod: method, source });
      if (!result.ok) return setError(result.error);
      if (source.kind === 'cart') cart.clear();
      // Navigate only: refreshing checkout now (cart empty) would redirect and cancel this navigation.
      if (result.data.status === 'pending_payment') router.push(`/checkout/pay/${result.data.orderNumber}`);
      else router.push(`/account/orders/${result.data.orderNumber}?placed=1`);
    });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="grid content-start gap-5">
        <Step number={1} title="Delivery address">
          <div className="grid gap-3">
            {addresses.map((saved) => (
              <label
                key={saved.id}
                className={cn(
                  'flex cursor-pointer gap-3 rounded-lg border p-3',
                  addressId === saved.id && !adding ? 'border-primary bg-accent/40' : '',
                )}
              >
                <input
                  type="radio"
                  name="address"
                  className="mt-1 accent-[var(--primary)]"
                  checked={addressId === saved.id && !adding}
                  onChange={() => {
                    setAddressId(saved.id);
                    setAdding(false);
                  }}
                />
                <AddressSummary value={saved} />
              </label>
            ))}
            {adding ? (
              <div className="rounded-lg border p-4">
                <AddressForm
                  initial={{ ...emptyAddress(customer), isDefault: addresses.length === 0 }}
                  submitLabel="Deliver here"
                  onSaved={({ id }) => {
                    setAddressId(id);
                    setAdding(false);
                    router.refresh();
                  }}
                  onCancel={addresses.length > 0 ? () => setAdding(false) : undefined}
                />
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setAdding(true)}
                className="w-fit font-medium text-primary text-sm hover:underline"
              >
                + Add a new address
              </button>
            )}
          </div>
        </Step>

        <Step number={2} title="Payment">
          <div className="grid gap-3">
            <PaymentOption
              checked={method === 'prepaid'}
              disabled={!onlineAvailable}
              onSelect={() => setMethod('prepaid')}
              icon={<CreditCard className="size-5" aria-hidden />}
              title="Pay online"
              note={
                onlineAvailable
                  ? `UPI, debit or credit card, net banking or wallet through Cashfree.${prepaidDiscountPercent > 0 ? ` Save ${prepaidDiscountPercent}% when you pay online.` : ''}`
                  : 'Online payment isn’t available right now.'
              }
            />
            <PaymentOption
              checked={method === 'cod'}
              disabled={!codAllowed}
              onSelect={() => setMethod('cod')}
              icon={<Banknote className="size-5" aria-hidden />}
              title="Cash on delivery"
              note={
                codAllowed
                  ? totals.cod.codFeePaise > 0
                    ? `Pay when it arrives. ${formatINR(totals.cod.codFeePaise)} extra for cash on delivery.`
                    : 'Pay in cash when your order arrives.'
                  : (totals.cod.codBlockedReason ?? '')
              }
            />
          </div>
        </Step>
      </div>

      <aside className="h-fit rounded-xl border p-5 lg:sticky lg:top-24">
        <h2 className="mb-3 font-semibold">Order summary</h2>
        <ul className="mb-4 grid gap-3">
          {lines.map((line) => (
            <li key={line.variantId} className="flex gap-3">
              <div className="relative aspect-[3/4] w-12 shrink-0 overflow-hidden rounded bg-muted">
                <ProductImage src={line.imageUrl} alt={line.name} sizes="48px" />
              </div>
              <div className="min-w-0 flex-1 text-sm">
                <p className="line-clamp-1">{line.name}</p>
                <p className="text-muted-foreground">
                  Size {line.size} × {line.quantity}
                </p>
                {line.problem ? <p className="text-destructive text-xs">{line.problem}</p> : null}
              </div>
              <span className="text-sm tabular-nums">{formatINR(line.unitPricePaise * line.quantity)}</span>
            </li>
          ))}
        </ul>
        <dl className="grid gap-1.5 border-t pt-3 text-sm tabular-nums">
          <Row label="Items" value={formatINR(chosen.subtotalPaise)} />
          {chosen.discountPaise > 0 ? (
            <Row label="Online payment discount" value={`− ${formatINR(chosen.discountPaise)}`} green />
          ) : null}
          {chosen.codFeePaise > 0 ? (
            <Row label="Cash on delivery charge" value={formatINR(chosen.codFeePaise)} />
          ) : null}
          <Row label="Delivery" value="Free" green />
          <div className="mt-1 flex justify-between border-t pt-2 font-semibold text-base">
            <dt>To pay</dt>
            <dd>{formatINR(chosen.totalPaise)}</dd>
          </div>
        </dl>
        {unavailable.length > 0 ? (
          <p role="alert" className="mt-3 text-destructive text-sm">
            Some items can’t be bought as they are. Update your cart first.
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="mt-3 text-destructive text-sm">
            {error}
          </p>
        ) : null}
        <button
          type="button"
          onClick={submit}
          disabled={pending || unavailable.length > 0 || !method}
          className="mt-4 h-12 w-full rounded-md bg-[var(--buy)] font-semibold text-[var(--buy-foreground)] disabled:opacity-50"
        >
          {pending
            ? 'Placing your order…'
            : method === 'prepaid'
              ? `Pay ${formatINR(chosen.totalPaise)}`
              : 'Place order'}
        </button>
      </aside>
    </div>
  );
}

function Step({ number, title, children }: { number: number; title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border p-5">
      <h2 className="mb-4 flex items-center gap-2 font-semibold">
        <span className="flex size-6 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs">
          {number}
        </span>
        {title}
      </h2>
      {children}
    </section>
  );
}

function PaymentOption(props: {
  checked: boolean;
  disabled: boolean;
  onSelect: () => void;
  icon: React.ReactNode;
  title: string;
  note: string;
}) {
  return (
    <label
      className={cn(
        'flex cursor-pointer gap-3 rounded-lg border p-3',
        props.checked && 'border-primary bg-accent/40',
        props.disabled && 'cursor-not-allowed opacity-60',
      )}
    >
      <input
        type="radio"
        name="payment"
        className="mt-1 accent-[var(--primary)]"
        checked={props.checked}
        disabled={props.disabled}
        onChange={props.onSelect}
      />
      <span className="text-primary">{props.icon}</span>
      <span>
        <span className="block font-medium text-sm">{props.title}</span>
        <span className="block text-muted-foreground text-xs">{props.note}</span>
      </span>
    </label>
  );
}

function Row({ label, value, green }: { label: string; value: string; green?: boolean }) {
  return (
    <div className="flex justify-between">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={green ? 'text-[var(--deal)]' : undefined}>{value}</dd>
    </div>
  );
}
