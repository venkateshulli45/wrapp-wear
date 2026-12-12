'use client';

import { Minus, Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, useTransition } from 'react';
import { toast } from 'sonner';
import { describeGuestCart } from '@/app/(store)/cart/actions';
import { ProductImage } from '@/components/product-image';
import { readGuestCart, useCart } from '@/components/store/cart/cart-provider';
import type { CartLine } from '@/lib/cart/core';
import { formatINR } from '@/lib/format';

export function CartView({ serverLines }: { serverLines: CartLine[] | null }) {
  const router = useRouter();
  const cart = useCart();
  const [lines, setLines] = useState<CartLine[] | null>(serverLines);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (serverLines) return setLines(serverLines);
    describeGuestCart(readGuestCart()).then((result) => setLines(result.ok ? result.data : []));
  }, [serverLines]);

  if (lines === null) return <p className="py-16 text-center text-muted-foreground">Loading your cart…</p>;
  if (lines.length === 0) {
    return (
      <div className="py-16 text-center">
        <p className="font-medium text-lg">Your cart is empty</p>
        <p className="mt-1 text-muted-foreground text-sm">Find something you like and add it here.</p>
        <Link href="/products" className="mt-5 inline-block rounded-md bg-primary px-5 py-2.5 text-primary-foreground">
          Start shopping
        </Link>
      </div>
    );
  }

  const buyable = lines.filter((line) => line.available);
  const items = buyable.reduce((sum, line) => sum + Math.min(line.quantity, line.stockQty), 0);
  const subtotal = buyable.reduce((sum, line) => sum + line.unitPricePaise * Math.min(line.quantity, line.stockQty), 0);
  const mrp = buyable.reduce((sum, line) => sum + line.mrpPaise * Math.min(line.quantity, line.stockQty), 0);

  function change(line: CartLine, quantity: number) {
    startTransition(async () => {
      const result = await cart.setQuantity(line.variantId, quantity);
      if (!result.ok) return void toast.error(result.error);
      if (result.capped) toast.message(`Only ${result.quantity} available in size ${line.size}.`);
      if (serverLines) router.refresh();
      else {
        const refreshed = await describeGuestCart(readGuestCart());
        setLines(refreshed.ok ? refreshed.data : []);
      }
    });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <ul className="divide-y rounded-xl border">
        {lines.map((line) => (
          <li key={line.variantId} className="flex gap-4 p-4">
            <Link
              href={`/p/${line.slug}`}
              className="relative aspect-[3/4] w-20 shrink-0 overflow-hidden rounded-md bg-muted sm:w-24"
            >
              <ProductImage src={line.imageUrl} alt={line.name} sizes="96px" />
            </Link>
            <div className="min-w-0 flex-1">
              <Link href={`/p/${line.slug}`} className="line-clamp-2 font-medium hover:underline">
                {line.name}
              </Link>
              <p className="text-muted-foreground text-sm">Size {line.size}</p>
              <p className="mt-1 text-sm tabular-nums">
                <span className="font-semibold">{formatINR(line.unitPricePaise)}</span>
                {line.mrpPaise > line.unitPricePaise ? (
                  <span className="ml-2 text-muted-foreground line-through">{formatINR(line.mrpPaise)}</span>
                ) : null}
              </p>
              {line.problem ? <p className="mt-1 font-medium text-destructive text-sm">{line.problem}</p> : null}
              <div className="mt-3 flex items-center gap-3">
                {line.available ? (
                  <div className="flex items-center rounded-md border">
                    <button
                      type="button"
                      aria-label="One fewer"
                      disabled={pending}
                      onClick={() => change(line, line.quantity - 1)}
                      className="p-2 hover:bg-muted"
                    >
                      <Minus className="size-4" />
                    </button>
                    <span className="w-8 text-center tabular-nums">
                      <span className="sr-only">Quantity </span>
                      {line.quantity}
                    </span>
                    <button
                      type="button"
                      aria-label="One more"
                      disabled={pending || line.quantity >= Math.min(10, line.stockQty)}
                      onClick={() => change(line, line.quantity + 1)}
                      className="p-2 hover:bg-muted disabled:opacity-40"
                    >
                      <Plus className="size-4" />
                    </button>
                  </div>
                ) : null}
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => change(line, 0)}
                  className="flex items-center gap-1 text-muted-foreground text-sm hover:text-destructive"
                >
                  <Trash2 className="size-4" aria-hidden />
                  Remove
                </button>
              </div>
            </div>
          </li>
        ))}
      </ul>
      <aside className="h-fit rounded-xl border p-5 lg:sticky lg:top-24">
        <h2 className="mb-3 font-semibold">Price details</h2>
        <dl className="grid gap-2 text-sm tabular-nums">
          <Row label={`Price (${items} ${items === 1 ? 'item' : 'items'})`} value={formatINR(mrp)} />
          {mrp > subtotal ? <Row label="Discount" value={`− ${formatINR(mrp - subtotal)}`} green /> : null}
          <Row label="Delivery" value="Free" green />
          <div className="mt-2 flex justify-between border-t pt-3 font-semibold text-base">
            <dt>Total</dt>
            <dd>{formatINR(subtotal)}</dd>
          </div>
        </dl>
        {mrp > subtotal ? (
          <p className="mt-3 font-medium text-[var(--deal)] text-sm">
            You save {formatINR(mrp - subtotal)} on this order
          </p>
        ) : null}
        <button
          type="button"
          disabled={buyable.length === 0}
          onClick={() => router.push(cart.signedIn ? '/checkout' : '/login?next=%2Fcheckout')}
          className="mt-4 h-12 w-full rounded-md bg-[var(--buy)] font-semibold text-[var(--buy-foreground)] disabled:opacity-50"
        >
          Place order
        </button>
        {!cart.signedIn ? (
          <p className="mt-2 text-center text-muted-foreground text-xs">
            You’ll sign in with your mobile number first.
          </p>
        ) : null}
      </aside>
    </div>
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
