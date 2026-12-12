'use client';

import { ShoppingBag } from 'lucide-react';
import Link from 'next/link';
import { useCart } from '@/components/store/cart/cart-provider';

export function CartButton() {
  const { count } = useCart();
  return (
    <Link
      href="/cart"
      aria-label={count > 0 ? `Cart, ${count} ${count === 1 ? 'item' : 'items'}` : 'Cart'}
      className="relative rounded-full p-2 hover:bg-muted"
    >
      <ShoppingBag className="size-5" />
      {count > 0 ? (
        <span className="absolute -top-0.5 -right-0.5 flex min-w-5 items-center justify-center rounded-full bg-[var(--buy)] px-1 font-semibold text-[11px] text-[var(--buy-foreground)] leading-5">
          {count > 99 ? '99+' : count}
        </span>
      ) : null}
    </Link>
  );
}
