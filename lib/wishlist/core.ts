import 'server-only';
import { and, desc, eq, sql } from 'drizzle-orm';
import { UNAVAILABLE_MESSAGE } from '@/lib/cart/core';
import type { StoreCard } from '@/lib/catalog/store-queries';
import { db } from '@/lib/db';
import { product, wishlistItem } from '@/lib/db/schema';
import { GuardError } from '@/lib/users/guards';

export async function toggleWishlistCore(userId: string, productId: string): Promise<{ saved: boolean }> {
  const removed = await db
    .delete(wishlistItem)
    .where(and(eq(wishlistItem.userId, userId), eq(wishlistItem.productId, productId)))
    .returning({ productId: wishlistItem.productId });
  if (removed.length > 0) return { saved: false };
  const [live] = await db
    .select({ id: product.id })
    .from(product)
    .where(and(eq(product.id, productId), eq(product.status, 'active')));
  if (!live) throw new GuardError(UNAVAILABLE_MESSAGE);
  await db.insert(wishlistItem).values({ userId, productId }).onConflictDoNothing();
  return { saved: true };
}

export async function wishlistProductIds(userId: string): Promise<string[]> {
  const rows = await db
    .select({ productId: wishlistItem.productId })
    .from(wishlistItem)
    .where(eq(wishlistItem.userId, userId));
  return rows.map((row) => row.productId);
}

/** Saved products still on the store, newest saved first. */
export async function listWishlist(userId: string): Promise<StoreCard[]> {
  return db
    .select({
      id: product.id,
      slug: product.slug,
      name: product.name,
      pricePaise: product.pricePaise,
      mrpPaise: product.mrpPaise,
      isNewArrival: product.isNewArrival,
      isBestSeller: product.isBestSeller,
      // Outer references spelled out: Drizzle drops table names inside select lists.
      inStock: sql<boolean>`EXISTS (SELECT 1 FROM "product_variant" v WHERE v.product_id = "product"."id" AND v.is_active AND v.stock_qty > 0)`,
      imageUrl: sql<
        string | null
      >`(SELECT i.url FROM "product_image" i WHERE i.product_id = "product"."id" ORDER BY i.sort_order LIMIT 1)`,
    })
    .from(wishlistItem)
    .innerJoin(product, eq(product.id, wishlistItem.productId))
    .where(and(eq(wishlistItem.userId, userId), eq(product.status, 'active')))
    .orderBy(desc(wishlistItem.createdAt));
}
