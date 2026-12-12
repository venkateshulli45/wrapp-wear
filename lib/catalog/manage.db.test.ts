import { and, eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { db } from '@/lib/db';
import { auditLog, product, productImage, productVariant } from '@/lib/db/schema';
import { createUser, uid } from '@/test/fixtures';
import { getProductForEdit, listAdminProducts } from './admin-queries';
import {
  addProductImageCore,
  createProductCore,
  moveProductImageCore,
  type ProductInput,
  saveCategoryCore,
  setProductStatusCore,
  updateProductCore,
} from './manage';

async function ctx() {
  const staff = await createUser({ role: 'catalog_manager' });
  return { staff: { id: staff.id, role: 'catalog_manager' as const }, actor: { userId: staff.id } };
}

const input = (name: string, overrides: Partial<ProductInput> = {}): ProductInput => ({
  name,
  categoryId: null,
  sizeChartId: null,
  description: '',
  fabricDetails: '100% linen',
  washCare: 'Machine wash cold',
  mrpRupees: '1,999',
  priceRupees: '1499',
  isNewArrival: true,
  isBestSeller: false,
  hsnCode: '6205',
  gstRate: 5,
  weightGrams: 400,
  variants: [
    { size: 'M', stockQty: 0, isActive: true },
    { size: 'L', stockQty: 0, isActive: true },
  ],
  ...overrides,
});

const audits = (entityId: string, action: string) =>
  db
    .select()
    .from(auditLog)
    .where(and(eq(auditLog.entityId, entityId), eq(auditLog.action, action)));

describe('catalog management (db)', () => {
  it('creates drafts with unique slugs and SKUs', async () => {
    const c = await ctx();
    const name = `Coastal Shirt ${uid()}`;
    const first = await createProductCore(c, input(name));
    const second = await createProductCore(c, input(name));

    const [a] = await db.select().from(product).where(eq(product.id, first.id));
    const [b] = await db.select().from(product).where(eq(product.id, second.id));
    expect(a).toMatchObject({ status: 'draft', mrpPaise: 199900, pricePaise: 149900 });
    expect(b.slug).toBe(`${a.slug}-2`);
    const skus = (await db.select({ sku: productVariant.sku }).from(productVariant)).map((row) => row.sku);
    expect(new Set(skus).size).toBe(skus.length);
    expect((await audits(first.id, 'product.created')).length).toBe(1);
  });

  it('refuses to publish an incomplete product and publishes a complete one', async () => {
    const c = await ctx();
    const { id } = await createProductCore(c, input(`Kurti ${uid()}`));
    await expect(setProductStatusCore(c, { id, status: 'active' })).rejects.toThrow(
      'Add at least one photo. Write a description. Add stock for at least one size.',
    );

    const edit = await getProductForEdit(id);
    await updateProductCore(c, {
      id,
      ...input('Kurti', {
        description: 'A light cotton kurti.',
        variants: (edit?.variants ?? []).map((variant) => ({
          id: variant.id,
          size: variant.size,
          stockQty: 4,
          isActive: true,
        })),
      }),
    });
    await addProductImageCore(c, { productId: id, url: '/media/x.jpg', alt: '' });
    await setProductStatusCore(c, { id, status: 'active' });

    const [row] = await db.select().from(product).where(eq(product.id, id));
    expect(row.status).toBe('active');
    expect((await audits(id, 'product.published')).length).toBe(1);
  });

  it('deactivates removed sizes instead of deleting them', async () => {
    const c = await ctx();
    const { id } = await createProductCore(c, input(`Shirt ${uid()}`));
    const edit = await getProductForEdit(id);
    const keep = edit?.variants.find((variant) => variant.size === 'M');
    await updateProductCore(c, {
      id,
      ...input('Shirt', { variants: [{ id: keep?.id, size: 'M', stockQty: 2, isActive: true }] }),
    });

    const variants = await db.select().from(productVariant).where(eq(productVariant.productId, id));
    expect(variants).toHaveLength(2);
    expect(variants.find((variant) => variant.size === 'L')?.isActive).toBe(false);
    expect(variants.find((variant) => variant.size === 'M')).toMatchObject({ isActive: true, stockQty: 2 });
  });

  it('keeps sales made while the editor was open', async () => {
    const c = await ctx();
    const { id } = await createProductCore(
      c,
      input(`Shirt ${uid()}`, { variants: [{ size: 'M', stockQty: 5, isActive: true }] }),
    );
    const opened = (await getProductForEdit(id))?.variants.find((variant) => variant.size === 'M');
    const m = { id: opened?.id, size: 'M', isActive: true, loadedStockQty: 5 };
    // Three sell while staff are editing.
    await db
      .update(productVariant)
      .set({ stockQty: 2 })
      .where(eq(productVariant.id, opened?.id as string));
    const stockNow = async () =>
      (
        await db
          .select()
          .from(productVariant)
          .where(eq(productVariant.id, opened?.id as string))
      )[0].stockQty;

    // Stock untouched in the form: saving other changes leaves live stock alone.
    await updateProductCore(c, { id, ...input('Shirt, renamed', { variants: [{ ...m, stockQty: 5 }] }) });
    expect(await stockNow()).toBe(2);

    // Stock edited from a stale number: refused, nothing written.
    await expect(
      updateProductCore(c, { id, ...input('Shirt, renamed', { variants: [{ ...m, stockQty: 8 }] }) }),
    ).rejects.toThrow('Stock for size M changed to 2 while you were editing. Check it and save again.');
    expect(await stockNow()).toBe(2);

    // Edited from the current number: saved.
    await updateProductCore(c, {
      id,
      ...input('Shirt, renamed', { variants: [{ ...m, loadedStockQty: 2, stockQty: 8 }] }),
    });
    expect(await stockNow()).toBe(8);
  });

  it('hides a product and audits it', async () => {
    const c = await ctx();
    const { id } = await createProductCore(c, input(`Hidden ${uid()}`));
    await setProductStatusCore(c, { id, status: 'archived' });
    expect((await audits(id, 'product.hidden')).length).toBe(1);
  });

  it('reorders photos', async () => {
    const c = await ctx();
    const { id } = await createProductCore(c, input(`Photos ${uid()}`));
    const first = await addProductImageCore(c, { productId: id, url: '/media/1.jpg', alt: '' });
    await addProductImageCore(c, { productId: id, url: '/media/2.jpg', alt: '' });
    await moveProductImageCore(c, { imageId: first.id, direction: 'down' });

    const images = await db
      .select()
      .from(productImage)
      .where(eq(productImage.productId, id))
      .orderBy(productImage.sortOrder);
    expect(images.map((image) => image.url)).toEqual(['/media/2.jpg', '/media/1.jpg']);
  });

  it('validates prices and lists products for the admin', async () => {
    const c = await ctx();
    await expect(createProductCore(c, input(`Bad ${uid()}`, { mrpRupees: 'abc' }))).rejects.toThrow(
      'Enter the MRP in rupees, like 1999.',
    );
    const category = await saveCategoryCore(c, { name: `Shirts ${uid()}`, isActive: true, sortOrder: 0 });
    const name = `Listed ${uid()}`;
    await createProductCore(c, input(name, { categoryId: category.id }));
    const { rows } = await listAdminProducts({ q: name, page: 1 });
    expect(rows[0]).toMatchObject({ name, status: 'draft', stock: 0, categoryName: expect.stringMatching(/^Shirts/) });
  });
});

describe('admin product list photos (db)', () => {
  it('shows the first photo', async () => {
    const c = await ctx();
    const name = `With photo ${uid()}`;
    const { id } = await createProductCore(c, input(name));
    await addProductImageCore(c, { productId: id, url: '/media/first.jpg', alt: '' });
    await addProductImageCore(c, { productId: id, url: '/media/second.jpg', alt: '' });
    const { rows } = await listAdminProducts({ q: name, page: 1 });
    expect(rows[0].imageUrl).toBe('/media/first.jpg');
  });
});
