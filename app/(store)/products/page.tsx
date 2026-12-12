import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { ListingFilters } from '@/components/store/filters';
import { ProductCard, ProductGrid } from '@/components/store/product-card';
import { WishlistButton } from '@/components/store/wishlist-button';
import { getCustomer } from '@/lib/customer-auth';
import { wishlistProductIds } from '@/lib/wishlist/core';
import { listStoreCategories, listStoreProducts, STORE_PAGE_SIZE, type StoreSort } from '@/lib/catalog/store-queries';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'Shop' };

type Params = Record<string, string | string[] | undefined>;
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value)?.trim() || undefined;
const SORTS: StoreSort[] = ['new', 'price_asc', 'price_desc', 'discount'];

export default async function ProductsPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const category = one(params.category);
  const q = one(params.q);
  const size = one(params.size);
  const sortParam = one(params.sort) as StoreSort | undefined;
  const sort = sortParam && SORTS.includes(sortParam) ? sortParam : 'new';
  const flag = one(params.flag) === 'new' ? 'new' : one(params.flag) === 'best' ? 'best' : undefined;
  const pageNumber = Number(one(params.page));
  const page = Number.isSafeInteger(pageNumber) && pageNumber > 0 ? pageNumber : 1;

  const customer = await getCustomer();
  const saved = new Set(customer ? await wishlistProductIds(customer.id) : []);
  const [{ rows, total }, categories] = await Promise.all([
    listStoreProducts({ category, q, size, sort, flag, page }),
    listStoreCategories(),
  ]);
  const categoryName = categories.find((c) => c.slug === category)?.name;
  const title = q
    ? `Results for “${q}”`
    : flag === 'new'
      ? 'New arrivals'
      : flag === 'best'
        ? 'Best sellers'
        : (categoryName ?? 'All products');
  const pages = Math.max(1, Math.ceil(total / STORE_PAGE_SIZE));
  const pageHref = (n: number) => {
    const next = new URLSearchParams();
    for (const [key, value] of Object.entries(params))
      if (key !== 'page' && one(value)) next.set(key, one(value) as string);
    if (n > 1) next.set('page', String(n));
    return `/products?${next.toString()}`;
  };

  return (
    <main className="mx-auto max-w-7xl px-4 py-6">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-semibold text-2xl">{title}</h1>
          <p className="text-muted-foreground text-sm">
            {total} {total === 1 ? 'product' : 'products'}
          </p>
        </div>
        <Suspense>
          <ListingFilters />
        </Suspense>
      </div>
      {categories.length > 0 && !q ? (
        <nav aria-label="Categories" className="mb-5 flex gap-2 overflow-x-auto [scrollbar-width:none]">
          <Chip href="/products" active={!category && !flag}>
            All
          </Chip>
          {categories.map((c) => (
            <Chip key={c.slug} href={`/products?category=${c.slug}`} active={category === c.slug}>
              {c.name}
            </Chip>
          ))}
        </nav>
      ) : null}
      {rows.length === 0 ? (
        <div className="py-16 text-center">
          <p className="font-medium">Nothing matches that yet.</p>
          <p className="mt-1 text-muted-foreground text-sm">Try another size or search, or browse everything.</p>
          <Link
            href="/products"
            className="mt-4 inline-block rounded-md bg-primary px-4 py-2 text-primary-foreground text-sm"
          >
            See all products
          </Link>
        </div>
      ) : (
        <ProductGrid>
          {rows.map((product, index) => (
            <ProductCard
              key={product.id}
              product={product}
              priority={index < 4}
              action={
                <WishlistButton
                  productId={product.id}
                  initialSaved={saved.has(product.id)}
                  signedIn={Boolean(customer)}
                />
              }
            />
          ))}
        </ProductGrid>
      )}
      {pages > 1 ? (
        <nav aria-label="Pages" className="mt-8 flex items-center justify-center gap-3 text-sm">
          {page > 1 ? (
            <Link href={pageHref(page - 1)} className="rounded-md border px-3 py-1.5 hover:bg-muted">
              Previous
            </Link>
          ) : null}
          <span className="text-muted-foreground">
            Page {page} of {pages}
          </span>
          {page < pages ? (
            <Link href={pageHref(page + 1)} className="rounded-md border px-3 py-1.5 hover:bg-muted">
              Next
            </Link>
          ) : null}
        </nav>
      ) : null}
    </main>
  );
}

function Chip({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'shrink-0 rounded-full border px-3 py-1 text-sm',
        active ? 'border-primary bg-accent font-medium text-accent-foreground' : 'hover:border-primary',
      )}
    >
      {children}
    </Link>
  );
}
