import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { db } from '@/lib/db';
import { product } from '@/lib/db/schema';
import { createUser, uid } from '@/test/fixtures';
import { addProductImageCore, createProductCore, type ProductInput, setProductStatusCore } from './manage';
import { getStoreProduct, listStoreProducts } from './store-queries';

async function ctx() {
  const staff = await createUser({ role: 'admin' });
  return { staff: { id: staff.id, role: 'admin' as const }, actor: { userId: staff.id } };
}

/** A unique word so each test only sees its own products. */
const tag = () => `zq${uid().replace(/[^a-z0-9]/g, '')}`;

async function makeProduct(
  c: Awaited<ReturnType<typeof ctx>>,
  name: string,
  opts: { price: string; sizes: Record<string, number>; publish?: boolean; override?: Record<string, string> },
) {
  const input: ProductInput = {
    name,
    categoryId: null,
    sizeChartId: null,
    description: 'Soft cotton',
    fabricDetails: '',
    washCare: '',
    mrpRupees: '2999',
    priceRupees: opts.price,
    isNewArrival: true,
    isBestSeller: false,
    hsnCode: '',
    gstRate: 5,
    weightGrams: 400,
    variants: Object.entries(opts.sizes).map(([size, stockQty]) => ({
      size,
      stockQty,
      isActive: true,
      priceOverrideRupees: opts.override?.[size] ?? '',
    })),
  };
  const { id } = await createProductCore(c, input);
  await addProductImageCore(c, { productId: id, url: '/media/x.jpg', alt: '' });
  if (opts.publish !== false) await setProductStatusCore(c, { id, status: 'active' });
  const [row] = await db.select().from(product).where(eq(product.id, id));
  return row;
}

describe('store queries (db)', () => {
  it('never shows drafts or hidden products', async () => {
    const c = await ctx();
    const word = tag();
    const live = await makeProduct(c, `${word} Live`, { price: '999', sizes: { M: 2 } });
    const draft = await makeProduct(c, `${word} Draft`, { price: '999', sizes: { M: 2 }, publish: false });
    const hidden = await makeProduct(c, `${word} Hidden`, { price: '999', sizes: { M: 2 } });
    await setProductStatusCore(c, { id: hidden.id, status: 'archived' });

    const { rows } = await listStoreProducts({ q: word, page: 1 });
    expect(rows.map((row) => row.name)).toEqual([`${word} Live`]);
    expect(await getStoreProduct(draft.slug)).toBeNull();
    expect(await getStoreProduct(hidden.slug)).toBeNull();
    expect((await getStoreProduct(live.slug))?.name).toBe(`${word} Live`);
  });

  it('filters by sizes in stock and sorts by price', async () => {
    const c = await ctx();
    const word = tag();
    await makeProduct(c, `${word} Cheap`, { price: '799', sizes: { S: 1, M: 0 } });
    await makeProduct(c, `${word} Dear`, { price: '1999', sizes: { M: 3 } });

    const mediums = await listStoreProducts({ q: word, size: 'm', page: 1 });
    expect(mediums.rows.map((row) => row.name)).toEqual([`${word} Dear`]);
    const byPrice = await listStoreProducts({ q: word, sort: 'price_asc', page: 1 });
    expect(byPrice.rows.map((row) => row.name)).toEqual([`${word} Cheap`, `${word} Dear`]);
    expect(byPrice.rows[0]).toMatchObject({ pricePaise: 79900, mrpPaise: 299900, inStock: true });
  });

  it('uses a size’s own price and lists sizes in shop order', async () => {
    const c = await ctx();
    const word = tag();
    const row = await makeProduct(c, `${word} Sized`, {
      price: '999',
      sizes: { XL: 1, S: 2, M: 0 },
      override: { XL: '1099' },
    });

    const found = await getStoreProduct(row.slug);
    expect(found?.variants.map((variant) => [variant.size, variant.pricePaise, variant.stockQty])).toEqual([
      ['S', 99900, 2],
      ['M', 99900, 0],
      ['XL', 109900, 1],
    ]);
  });
});
