import type { Metadata } from 'next';
import { CartView } from '@/components/store/cart/cart-view';
import { getCart } from '@/lib/cart/core';
import { getCustomer } from '@/lib/customer-auth';

export const metadata: Metadata = { title: 'Your cart' };

export default async function CartPage() {
  const customer = await getCustomer();
  const lines = customer ? await getCart(customer.id) : null;
  return (
    <main className="mx-auto max-w-6xl px-4 py-6">
      <h1 className="mb-4 font-semibold text-2xl">Your cart</h1>
      <CartView serverLines={lines} />
    </main>
  );
}
