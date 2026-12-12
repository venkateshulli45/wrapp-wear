import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { db } from '@/lib/db';
import { product } from '@/lib/db/schema';
import { createLiveProduct, setStock } from '@/test/catalog-fixtures';
import { createUser } from '@/test/fixtures';
import { addToCartCore, cartCount, describeLines, getCart, mergeGuestCartCore, setCartQuantityCore } from './core';

describe('cart (db)', () => {
  it('adds up quantities but never beyond stock or 10', async () => {
    const shopper = await createUser();
    const { variants } = await createLiveProduct({ M: 3, L: 50 });

    expect(await addToCartCore(shopper.id, { variantId: variants.M, quantity: 2 })).toEqual({
      quantity: 2,
      capped: false,
    });
    expect(await addToCartCore(shopper.id, { variantId: variants.M, quantity: 2 })).toEqual({
      quantity: 3,
      capped: true,
    });
    expect(await addToCartCore(shopper.id, { variantId: variants.L, quantity: 12 })).toEqual({
      quantity: 10,
      capped: true,
    });
    expect(await cartCount(shopper.id)).toBe(13);
  });

  it('refuses sold-out sizes and hidden products', async () => {
    const shopper = await createUser();
    const { product: p, variants } = await createLiveProduct({ M: 0, L: 2 });
    await expect(addToCartCore(shopper.id, { variantId: variants.M, quantity: 1 })).rejects.toThrow(
      'This size is sold out.',
    );
    await db.update(product).set({ status: 'archived' }).where(eq(product.id, p.id));
    await expect(addToCartCore(shopper.id, { variantId: variants.L, quantity: 1 })).rejects.toThrow(
      'This product isn’t available any more.',
    );
  });

  it('shows problems on lines that can no longer be bought', async () => {
    const shopper = await createUser();
    const { variants } = await createLiveProduct({ M: 4, L: 4 });
    await addToCartCore(shopper.id, { variantId: variants.M, quantity: 3 });
    await addToCartCore(shopper.id, { variantId: variants.L, quantity: 1 });
    await setStock(variants.M, 2);
    await setStock(variants.L, 0);

    const lines = await getCart(shopper.id);
    expect(lines.find((line) => line.size === 'M')).toMatchObject({
      available: true,
      quantity: 3,
      stockQty: 2,
      problem: 'Only 2 left',
    });
    expect(lines.find((line) => line.size === 'L')).toMatchObject({ available: false, problem: 'Sold out' });
  });

  it('merges a guest cart into the account', async () => {
    const shopper = await createUser();
    const { variants } = await createLiveProduct({ M: 5, S: 1 });
    await addToCartCore(shopper.id, { variantId: variants.M, quantity: 2 });
    await mergeGuestCartCore(shopper.id, [
      { variantId: variants.M, quantity: 4 },
      { variantId: variants.S, quantity: 3 },
      { variantId: '00000000-0000-0000-0000-000000000000', quantity: 1 },
    ]);
    const lines = await getCart(shopper.id);
    expect(lines.map((line) => [line.size, line.quantity])).toEqual(
      expect.arrayContaining([
        ['M', 5],
        ['S', 1],
      ]),
    );
    expect(lines).toHaveLength(2);
  });

  it('sets and removes quantities, and describes guest lines', async () => {
    const shopper = await createUser();
    const { variants } = await createLiveProduct({ M: 5 });
    await setCartQuantityCore(shopper.id, { variantId: variants.M, quantity: 4 });
    expect(await cartCount(shopper.id)).toBe(4);
    await setCartQuantityCore(shopper.id, { variantId: variants.M, quantity: 0 });
    expect(await cartCount(shopper.id)).toBe(0);

    const guest = await describeLines([{ variantId: variants.M, quantity: 2 }]);
    expect(guest[0]).toMatchObject({
      size: 'M',
      quantity: 2,
      unitPricePaise: 99900,
      mrpPaise: 149900,
      available: true,
      problem: null,
    });
  });
});
