import Link from 'next/link';
import { ProductImage } from '@/components/product-image';
import { Price } from '@/components/store/price';
import type { StoreCard } from '@/lib/catalog/store-queries';

export function ProductCard({
  product,
  priority,
  action,
}: {
  product: StoreCard;
  priority?: boolean;
  action?: React.ReactNode;
}) {
  return (
    <article className="group relative flex flex-col">
      <Link href={`/p/${product.slug}`} className="flex flex-1 flex-col">
        <div className="relative aspect-[3/4] overflow-hidden rounded-lg bg-muted">
          <ProductImage
            src={product.imageUrl}
            alt={product.name}
            sizes="(min-width: 1024px) 20vw, (min-width: 640px) 30vw, 50vw"
            priority={priority}
            className="transition-transform duration-500 group-hover:scale-[1.03]"
          />
          {!product.inStock ? (
            <span className="absolute inset-x-0 bottom-0 bg-white/85 py-1.5 text-center font-medium text-sm">
              Sold out
            </span>
          ) : product.isNewArrival ? (
            <span className="absolute top-2 left-2 rounded bg-white px-1.5 py-0.5 font-medium text-[11px] text-primary">
              New
            </span>
          ) : null}
        </div>
        <h3 className="mt-2 line-clamp-2 text-sm leading-snug">{product.name}</h3>
        <div className="mt-1">
          <Price pricePaise={product.pricePaise} mrpPaise={product.mrpPaise} />
        </div>
      </Link>
      {action ? <div className="absolute top-2 right-2">{action}</div> : null}
    </article>
  );
}

export function ProductGrid({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">{children}</div>
  );
}
