import { Banknote, RotateCcw, Truck } from 'lucide-react';
import Link from 'next/link';
import { ProductCard, ProductGrid } from '@/components/store/product-card';
import { WishlistButton } from '@/components/store/wishlist-button';
import { getCustomer } from '@/lib/customer-auth';
import { wishlistProductIds } from '@/lib/wishlist/core';
import { listStoreCategories, listStoreProducts, type StoreCard } from '@/lib/catalog/store-queries';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const customer = await getCustomer();
  const saved = new Set(customer ? await wishlistProductIds(customer.id) : []);
  const [newArrivals, bestSellers, categories] = await Promise.all([
    listStoreProducts({ flag: 'new', page: 1, limit: 10 }),
    listStoreProducts({ flag: 'best', page: 1, limit: 10 }),
    listStoreCategories(),
  ]);

  return (
    <main>
      <section className="bg-primary text-primary-foreground">
        <div className="mx-auto grid max-w-7xl gap-6 px-4 py-10 sm:py-14 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] md:items-end">
          <div>
            <h1 className="font-display text-4xl italic leading-tight sm:text-5xl">Made for the coast.</h1>
            <p className="mt-3 max-w-md text-white/85">
              Breathable shirts and kurtis from Visakhapatnam, delivered to your door in a day or two.
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              <Link
                href="/products?flag=new"
                className="rounded-md bg-[var(--buy)] px-5 py-2.5 font-semibold text-[var(--buy-foreground)] text-sm"
              >
                Shop new arrivals
              </Link>
              <Link
                href="/products"
                className="rounded-md border border-white/50 px-5 py-2.5 text-sm text-white hover:bg-white/10"
              >
                See everything
              </Link>
            </div>
          </div>
          {categories.length > 0 ? (
            <nav aria-label="Shop by category" className="flex flex-wrap gap-2 md:justify-end">
              {categories.map((c) => (
                <Link
                  key={c.slug}
                  href={`/products?category=${c.slug}`}
                  className="rounded-full bg-white/10 px-4 py-2 text-sm hover:bg-white/20"
                >
                  {c.name}
                </Link>
              ))}
            </nav>
          ) : null}
        </div>
      </section>

      <ul className="mx-auto grid max-w-7xl grid-cols-3 gap-2 px-4 py-4 text-center text-muted-foreground text-xs sm:text-sm">
        <li className="flex flex-col items-center gap-1 sm:flex-row sm:justify-center sm:gap-2">
          <Truck className="size-4 text-primary" aria-hidden /> Free delivery
        </li>
        <li className="flex flex-col items-center gap-1 sm:flex-row sm:justify-center sm:gap-2">
          <Banknote className="size-4 text-primary" aria-hidden /> Cash on delivery
        </li>
        <li className="flex flex-col items-center gap-1 sm:flex-row sm:justify-center sm:gap-2">
          <RotateCcw className="size-4 text-primary" aria-hidden /> Easy returns
        </li>
      </ul>

      <Shelf
        title="New arrivals"
        href="/products?flag=new"
        products={newArrivals.rows}
        saved={saved}
        signedIn={Boolean(customer)}
        priority
      />
      <Shelf
        title="Best sellers"
        href="/products?flag=best"
        products={bestSellers.rows}
        saved={saved}
        signedIn={Boolean(customer)}
      />
      {newArrivals.rows.length === 0 && bestSellers.rows.length === 0 ? (
        <p className="mx-auto max-w-7xl px-4 py-16 text-center text-muted-foreground">
          New styles are on their way. Check back soon.
        </p>
      ) : null}
    </main>
  );
}

function Shelf({
  title,
  href,
  products,
  saved,
  signedIn,
  priority,
}: {
  title: string;
  href: string;
  products: StoreCard[];
  saved: Set<string>;
  signedIn: boolean;
  priority?: boolean;
}) {
  if (products.length === 0) return null;
  return (
    <section className="mx-auto max-w-7xl px-4 py-6">
      <div className="mb-4 flex items-baseline justify-between">
        <h2 className="font-semibold text-xl">{title}</h2>
        <Link href={href} className="text-primary text-sm hover:underline">
          View all
        </Link>
      </div>
      <ProductGrid>
        {products.map((product, index) => (
          <ProductCard
            key={product.id}
            product={product}
            priority={priority && index < 2}
            action={<WishlistButton productId={product.id} initialSaved={saved.has(product.id)} signedIn={signedIn} />}
          />
        ))}
      </ProductGrid>
    </section>
  );
}
