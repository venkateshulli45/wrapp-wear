'use client';

import { ShoppingBag } from 'lucide-react';
import Link from 'next/link';

/** Header cart link; the item count is added with the cart. */
export function CartButton() {
  return (
    <Link href="/cart" aria-label="Cart" className="relative rounded-full p-2 hover:bg-muted">
      <ShoppingBag className="size-5" />
    </Link>
  );
}
