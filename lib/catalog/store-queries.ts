import 'server-only';
import { and, asc, count, desc, eq, exists, ilike, isNull, or, type SQL, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { category, cmsPage, product, productImage, productVariant, sizeChart } from '@/lib/db/schema';

export const STORE_PAGE_SIZE = 24;
const SIZE_ORDER = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL', '3XL', '4XL'];

export type StoreSort = 'new' | 'price_asc' | 'price_desc' | 'discount';
export type StoreCard = {
  id: string;
  slug: string;
  name: string;
  imageUrl: string | null;
  pricePaise: number;
  mrpPaise: number;
  inStock: boolean;
  isNewArrival: boolean;
  isBestSeller: boolean;
};

/** Live products only: published, and in a category that is shown (or no category). */
const visible = and(
  eq(product.status, 'active'),
  or(
    isNull(product.categoryId),
    exists(
      db
        .select({ one: sql`1` })
        .from(category)
        .where(and(eq(category.id, product.categoryId), eq(category.isActive, true))),
    ),
  ),
) as SQL;

// Outer references are spelled out: Drizzle drops table names inside select lists.
const inStockSql = sql<boolean>`EXISTS (SELECT 1 FROM "product_variant" v WHERE v.product_id = "product"."id" AND v.is_active AND v.stock_qty > 0)`;
const firstImageSql = sql<
  string | null
>`(SELECT i.url FROM "product_image" i WHERE i.product_id = "product"."id" ORDER BY i.sort_order LIMIT 1)`;

export async function listStoreProducts(filters: {
  category?: string;
  q?: string;
  size?: string;
  sort?: StoreSort;
  flag?: 'new' | 'best';
  page: number;
  limit?: number;
}): Promise<{ rows: StoreCard[]; total: number }> {
  const conditions: SQL[] = [visible];
  if (filters.category) {
    conditions.push(
      exists(
        db
          .select({ one: sql`1` })
          .from(category)
          .where(and(eq(category.id, product.categoryId), eq(category.slug, filters.category))),
      ),
    );
  }
  if (filters.q?.trim()) {
    const term = `%${filters.q.trim()}%`;
    conditions.push(
      or(ilike(product.name, term), ilike(product.description, term), ilike(product.fabricDetails, term)) as SQL,
    );
  }
  if (filters.size?.trim()) {
    const size = filters.size.trim().toUpperCase();
    conditions.push(
      exists(
        db
          .select({ one: sql`1` })
          .from(productVariant)
          .where(
            and(
              eq(productVariant.productId, product.id),
              eq(productVariant.size, size),
              eq(productVariant.isActive, true),
              sql`${productVariant.stockQty} > 0`,
            ),
          ),
      ),
    );
  }
  if (filters.flag === 'new') conditions.push(eq(product.isNewArrival, true));
  if (filters.flag === 'best') conditions.push(eq(product.isBestSeller, true));
  const where = and(...conditions);

  const order = {
    new: [desc(product.createdAt)],
    price_asc: [asc(product.pricePaise)],
    price_desc: [desc(product.pricePaise)],
    discount: [desc(sql`(${product.mrpPaise} - ${product.pricePaise})::float / nullif(${product.mrpPaise}, 0)`)],
  }[filters.sort ?? 'new'];
  const limit = filters.limit ?? STORE_PAGE_SIZE;

  const [rows, [{ total }]] = await Promise.all([
    db
      .select({
        id: product.id,
        slug: product.slug,
        name: product.name,
        pricePaise: product.pricePaise,
        mrpPaise: product.mrpPaise,
        isNewArrival: product.isNewArrival,
        isBestSeller: product.isBestSeller,
        inStock: inStockSql,
        imageUrl: firstImageSql,
      })
      .from(product)
      .where(where)
      // Sold-out products go after everything that can be bought.
      .orderBy(desc(inStockSql), ...order, asc(product.name))
      .limit(limit)
      .offset((filters.page - 1) * limit),
    db.select({ total: count() }).from(product).where(where),
  ]);
  return { rows, total };
}

export async function getStoreProduct(slug: string) {
  const [found] = await db
    .select({ product, categoryName: category.name, categorySlug: category.slug })
    .from(product)
    .leftJoin(category, eq(category.id, product.categoryId))
    .where(and(eq(product.slug, slug), visible));
  if (!found) return null;
  const p = found.product;
  const [images, variants, chart] = await Promise.all([
    db.select().from(productImage).where(eq(productImage.productId, p.id)).orderBy(asc(productImage.sortOrder)),
    db
      .select()
      .from(productVariant)
      .where(and(eq(productVariant.productId, p.id), eq(productVariant.isActive, true))),
    p.sizeChartId ? db.select().from(sizeChart).where(eq(sizeChart.id, p.sizeChartId)) : Promise.resolve([]),
  ]);
  const rank = (size: string) => {
    const index = SIZE_ORDER.indexOf(size);
    return index === -1 ? SIZE_ORDER.length + Number.parseFloat(size || '0') : index;
  };
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    description: p.description,
    fabricDetails: p.fabricDetails,
    washCare: p.washCare,
    pricePaise: p.pricePaise,
    mrpPaise: p.mrpPaise,
    isNewArrival: p.isNewArrival,
    isBestSeller: p.isBestSeller,
    category: found.categorySlug ? { name: found.categoryName as string, slug: found.categorySlug } : null,
    images: images.map((image) => ({ id: image.id, url: image.url, alt: image.alt })),
    variants: variants
      .map((variant) => ({
        id: variant.id,
        size: variant.size,
        stockQty: variant.stockQty,
        pricePaise: variant.priceOverridePaise ?? p.pricePaise,
      }))
      .sort((a, b) => rank(a.size) - rank(b.size) || a.size.localeCompare(b.size)),
    sizeChart: chart[0]
      ? {
          name: chart[0].name,
          unit: chart[0].unit,
          columns: chart[0].columns,
          rows: chart[0].rows,
          howToMeasure: chart[0].howToMeasure,
        }
      : null,
  };
}

export type StoreProduct = NonNullable<Awaited<ReturnType<typeof getStoreProduct>>>;

export async function listStoreCategories() {
  return db
    .select({ name: category.name, slug: category.slug })
    .from(category)
    .where(eq(category.isActive, true))
    .orderBy(asc(category.sortOrder), asc(category.name));
}

export async function getCmsPage(slug: string) {
  const [page] = await db.select().from(cmsPage).where(eq(cmsPage.slug, slug));
  return page ?? null;
}
