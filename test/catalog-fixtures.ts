import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { product, productImage, productVariant } from '@/lib/db/schema';
import { uid } from './fixtures';

/** A live product with the given sizes and stock, priced ₹999 (MRP ₹1,499). */
export async function createLiveProduct(
  sizes: Record<string, number>,
  opts: { status?: 'active' | 'draft' | 'archived'; price?: number } = {},
) {
  const code = uid();
  const [p] = await db
    .insert(product)
    .values({
      slug: `cart-${code}`,
      name: `Cart Shirt ${code}`,
      description: 'Linen',
      mrpPaise: 149900,
      pricePaise: opts.price ?? 99900,
      status: opts.status ?? 'active',
    })
    .returning();
  await db.insert(productImage).values({ productId: p.id, url: '/seed/placeholder-1.svg', alt: p.name });
  const variants: Record<string, string> = {};
  for (const [size, stockQty] of Object.entries(sizes)) {
    const [v] = await db
      .insert(productVariant)
      .values({ productId: p.id, size, sku: `CART-${code}-${size}`, stockQty })
      .returning();
    variants[size] = v.id;
  }
  return { product: p, variants };
}

export async function setStock(variantId: string, stockQty: number) {
  await db.update(productVariant).set({ stockQty }).where(eq(productVariant.id, variantId));
}
