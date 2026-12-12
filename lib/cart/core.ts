import 'server-only';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { db, type DbOrTx } from '@/lib/db';
import { cartItem, product, productVariant } from '@/lib/db/schema';
import { GuardError } from '@/lib/users/guards';

/** Shopping cart: in the database for signed-in shoppers, in the browser for guests. */

export const MAX_LINE_QUANTITY = 10;
export const UNAVAILABLE_MESSAGE = 'This product isn’t available any more.';

export type CartItemInput = { variantId: string; quantity: number };

export type CartLine = {
  variantId: string;
  productId: string;
  slug: string;
  name: string;
  size: string;
  imageUrl: string | null;
  unitPricePaise: number;
  mrpPaise: number;
  quantity: number;
  stockQty: number;
  available: boolean;
  problem: string | null;
};

const isUuid = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

async function loadVariants(tx: DbOrTx, variantIds: string[]) {
  const ids = variantIds.filter(isUuid);
  if (ids.length === 0) return [];
  return tx
    .select({
      variantId: productVariant.id,
      size: productVariant.size,
      stockQty: productVariant.stockQty,
      variantActive: productVariant.isActive,
      priceOverridePaise: productVariant.priceOverridePaise,
      productId: product.id,
      slug: product.slug,
      name: product.name,
      status: product.status,
      pricePaise: product.pricePaise,
      mrpPaise: product.mrpPaise,
      // Outer reference spelled out: Drizzle drops table names inside select lists.
      imageUrl: sql<
        string | null
      >`(SELECT i.url FROM "product_image" i WHERE i.product_id = "product"."id" ORDER BY i.sort_order LIMIT 1)`,
    })
    .from(productVariant)
    .innerJoin(product, eq(product.id, productVariant.productId))
    .where(inArray(productVariant.id, ids));
}

/** Today's price, stock and availability for a list of cart items (unknown ids are dropped). */
export async function describeLines(items: CartItemInput[], tx: DbOrTx = db): Promise<CartLine[]> {
  const rows = new Map(
    (
      await loadVariants(
        tx,
        items.map((item) => item.variantId),
      )
    ).map((row) => [row.variantId, row]),
  );
  return items.flatMap((item) => {
    const row = rows.get(item.variantId);
    if (!row) return [];
    const onSale = row.status === 'active' && row.variantActive;
    const problem = !onSale
      ? 'No longer available'
      : row.stockQty <= 0
        ? 'Sold out'
        : item.quantity > row.stockQty
          ? `Only ${row.stockQty} left`
          : null;
    return [
      {
        variantId: row.variantId,
        productId: row.productId,
        slug: row.slug,
        name: row.name,
        size: row.size,
        imageUrl: row.imageUrl,
        unitPricePaise: row.priceOverridePaise ?? row.pricePaise,
        mrpPaise: row.mrpPaise,
        quantity: item.quantity,
        stockQty: row.stockQty,
        available: onSale && row.stockQty > 0,
        problem,
      },
    ];
  });
}

export async function getCart(userId: string, tx: DbOrTx = db): Promise<CartLine[]> {
  const items = await tx
    .select({ variantId: cartItem.variantId, quantity: cartItem.quantity })
    .from(cartItem)
    .where(eq(cartItem.userId, userId))
    .orderBy(asc(cartItem.createdAt));
  return describeLines(items, tx);
}

export async function cartCount(userId: string): Promise<number> {
  const [row] = await db
    .select({ total: sql<number>`coalesce(sum(${cartItem.quantity}), 0)`.mapWith(Number) })
    .from(cartItem)
    .where(eq(cartItem.userId, userId));
  return row?.total ?? 0;
}

async function purchasable(variantId: string) {
  const [row] = await loadVariants(db, [variantId]);
  if (!row || row.status !== 'active' || !row.variantActive) throw new GuardError(UNAVAILABLE_MESSAGE);
  if (row.stockQty <= 0) throw new GuardError('This size is sold out.');
  return row;
}

async function writeQuantity(userId: string, variantId: string, quantity: number) {
  await db
    .insert(cartItem)
    .values({ userId, variantId, quantity })
    .onConflictDoUpdate({ target: [cartItem.userId, cartItem.variantId], set: { quantity, updatedAt: new Date() } });
}

export async function addToCartCore(
  userId: string,
  input: CartItemInput,
): Promise<{ quantity: number; capped: boolean }> {
  const wanted = Math.max(1, Math.floor(input.quantity));
  const row = await purchasable(input.variantId);
  const [existing] = await db
    .select({ quantity: cartItem.quantity })
    .from(cartItem)
    .where(and(eq(cartItem.userId, userId), eq(cartItem.variantId, input.variantId)));
  const desired = (existing?.quantity ?? 0) + wanted;
  const quantity = Math.min(desired, MAX_LINE_QUANTITY, row.stockQty);
  await writeQuantity(userId, input.variantId, quantity);
  return { quantity, capped: quantity < desired };
}

export async function setCartQuantityCore(userId: string, input: CartItemInput): Promise<{ quantity: number }> {
  const wanted = Math.floor(input.quantity);
  if (wanted <= 0) {
    await db.delete(cartItem).where(and(eq(cartItem.userId, userId), eq(cartItem.variantId, input.variantId)));
    return { quantity: 0 };
  }
  const row = await purchasable(input.variantId);
  const quantity = Math.min(wanted, MAX_LINE_QUANTITY, row.stockQty);
  await writeQuantity(userId, input.variantId, quantity);
  return { quantity };
}

/** Adds a guest's browser cart to the account; lines that can't be bought are skipped. */
export async function mergeGuestCartCore(userId: string, items: CartItemInput[]): Promise<void> {
  for (const item of items.slice(0, 50)) {
    try {
      await addToCartCore(userId, item);
    } catch (error) {
      if (!(error instanceof GuardError)) throw error;
    }
  }
}

export async function clearCartCore(tx: DbOrTx, userId: string): Promise<void> {
  await tx.delete(cartItem).where(eq(cartItem.userId, userId));
}
