import { describe, expect, it } from 'vitest';
import { createLiveProduct } from '@/test/catalog-fixtures';
import { createUser } from '@/test/fixtures';
import { listWishlist, toggleWishlistCore, wishlistProductIds } from './core';

describe('wishlist (db)', () => {
  it('saves and removes a product', async () => {
    const shopper = await createUser();
    const { product } = await createLiveProduct({ M: 1 });
    expect(await toggleWishlistCore(shopper.id, product.id)).toEqual({ saved: true });
    expect(await wishlistProductIds(shopper.id)).toEqual([product.id]);
    expect((await listWishlist(shopper.id)).map((card) => card.id)).toEqual([product.id]);
    expect(await toggleWishlistCore(shopper.id, product.id)).toEqual({ saved: false });
    expect(await wishlistProductIds(shopper.id)).toEqual([]);
  });

  it('won’t save a product that isn’t on the store', async () => {
    const shopper = await createUser();
    const { product } = await createLiveProduct({ M: 1 }, { status: 'draft' });
    await expect(toggleWishlistCore(shopper.id, product.id)).rejects.toThrow('This product isn’t available any more.');
  });
});
