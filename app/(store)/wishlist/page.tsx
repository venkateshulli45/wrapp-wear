import type { Metadata } from 'next';
import Link from 'next/link';
import { ProductCard, ProductGrid } from '@/components/store/product-card';
import { WishlistButton } from '@/components/store/wishlist-button';
import { requireCustomer } from '@/lib/customer-auth';
import { listWishlist } from '@/lib/wishlist/core';

export const metadata: Metadata = { title: 'Your wishlist' };

export default async function WishlistPage() {
  const customer = await requireCustomer('/wishlist');
  const products = await listWishlist(customer.id);
  return (
    <main className="mx-auto max-w-7xl px-4 py-6">
      <h1 className="mb-4 font-semibold text-2xl">Your wishlist</h1>
      {products.length === 0 ? (
        <div className="py-16 text-center">
          <p className="font-medium">Nothing saved yet</p>
          <p className="mt-1 text-muted-foreground text-sm">Tap the heart on any product to keep it here.</p>
          <Link
            href="/products"
            className="mt-5 inline-block rounded-md bg-primary px-5 py-2.5 text-primary-foreground"
          >
            Browse products
          </Link>
        </div>
      ) : (
        <ProductGrid>
          {products.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              action={<WishlistButton productId={product.id} initialSaved signedIn />}
            />
          ))}
        </ProductGrid>
      )}
    </main>
  );
}
