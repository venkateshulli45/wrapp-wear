import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ProductGallery } from '@/components/store/product-gallery';
import { ProductPurchase } from '@/components/store/product-purchase';
import { ShareButtons } from '@/components/store/share-buttons';
import { SizeChartDialog } from '@/components/store/size-chart-dialog';
import { WishlistButton } from '@/components/store/wishlist-button';
import { getCustomer } from '@/lib/customer-auth';
import { wishlistProductIds } from '@/lib/wishlist/core';
import { getStoreProduct } from '@/lib/catalog/store-queries';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const product = await getStoreProduct((await params).slug);
  return product ? { title: product.name, description: product.description.slice(0, 160) } : { title: 'Not found' };
}

export default async function ProductPage({ params }: Props) {
  const product = await getStoreProduct((await params).slug);
  if (!product) notFound();
  const customer = await getCustomer();
  const saved = customer ? (await wishlistProductIds(customer.id)).includes(product.id) : false;

  return (
    <main className="mx-auto max-w-7xl px-4 pt-4 pb-28 md:pb-10">
      <nav aria-label="Breadcrumb" className="mb-3 text-muted-foreground text-sm">
        <Link href="/products" className="hover:text-foreground">
          Shop
        </Link>
        {product.category ? (
          <>
            {' / '}
            <Link href={`/products?category=${product.category.slug}`} className="hover:text-foreground">
              {product.category.name}
            </Link>
          </>
        ) : null}
      </nav>
      <div className="grid gap-8 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <ProductGallery images={product.images} name={product.name} />
        <div className="grid content-start gap-6">
          <div>
            {product.isBestSeller ? <p className="mb-1 font-medium text-[var(--deal)] text-xs">Best seller</p> : null}
            <h1 className="font-semibold text-2xl leading-tight">{product.name}</h1>
          </div>
          <ProductPurchase
            productId={product.id}
            variants={product.variants}
            mrpPaise={product.mrpPaise}
            basePricePaise={product.pricePaise}
            sizeChart={product.sizeChart ? <SizeChartDialog chart={product.sizeChart} /> : null}
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <WishlistButton productId={product.id} initialSaved={saved} signedIn={Boolean(customer)} variant="button" />
            <ShareButtons name={product.name} path={`/p/${product.slug}`} />
          </div>
          <dl className="grid gap-4 border-t pt-5 text-sm">
            {product.description ? <Detail title="About this product">{product.description}</Detail> : null}
            {product.fabricDetails ? <Detail title="Fabric">{product.fabricDetails}</Detail> : null}
            {product.washCare ? <Detail title="Wash and care">{product.washCare}</Detail> : null}
          </dl>
        </div>
      </div>
    </main>
  );
}

function Detail({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="font-medium">{title}</dt>
      <dd className="mt-1 whitespace-pre-line text-muted-foreground leading-relaxed">{children}</dd>
    </div>
  );
}
