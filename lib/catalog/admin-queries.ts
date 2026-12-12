import 'server-only';
import { and, asc, count, desc, eq, ilike, type SQL, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { category, type ProductStatus, product, productImage, productVariant, sizeChart } from '@/lib/db/schema';

export const ADMIN_PRODUCTS_PAGE_SIZE = 25;

export async function listAdminProducts(filters: {
  status?: ProductStatus;
  categoryId?: string;
  q?: string;
  page: number;
}) {
  const conditions: SQL[] = [];
  if (filters.status) conditions.push(eq(product.status, filters.status));
  if (filters.categoryId) conditions.push(eq(product.categoryId, filters.categoryId));
  if (filters.q?.trim()) conditions.push(ilike(product.name, `%${filters.q.trim()}%`));
  const where = conditions.length ? and(...conditions) : undefined;

  const [rows, [{ total }], counts] = await Promise.all([
    db
      .select({
        id: product.id,
        name: product.name,
        slug: product.slug,
        status: product.status,
        pricePaise: product.pricePaise,
        mrpPaise: product.mrpPaise,
        updatedAt: product.updatedAt,
        categoryName: category.name,
        // Outer references spelled out: Drizzle drops table names inside select lists.
        stock:
          sql<number>`(SELECT coalesce(sum(v.stock_qty), 0) FROM "product_variant" v WHERE v.product_id = "product"."id" AND v.is_active)`.mapWith(
            Number,
          ),
        imageUrl: sql<
          string | null
        >`(SELECT i.url FROM "product_image" i WHERE i.product_id = "product"."id" ORDER BY i.sort_order LIMIT 1)`,
      })
      .from(product)
      .leftJoin(category, eq(category.id, product.categoryId))
      .where(where)
      .orderBy(desc(product.updatedAt))
      .limit(ADMIN_PRODUCTS_PAGE_SIZE)
      .offset((filters.page - 1) * ADMIN_PRODUCTS_PAGE_SIZE),
    db.select({ total: count() }).from(product).where(where),
    db.select({ status: product.status, value: count() }).from(product).groupBy(product.status),
  ]);
  const statusCounts = Object.fromEntries(counts.map((row) => [row.status, row.value])) as Partial<
    Record<ProductStatus, number>
  >;
  return { rows, total, statusCounts };
}

export async function getProductForEdit(id: string) {
  const [found] = await db.select().from(product).where(eq(product.id, id));
  if (!found) return null;
  const [images, variants] = await Promise.all([
    db.select().from(productImage).where(eq(productImage.productId, id)).orderBy(asc(productImage.sortOrder)),
    db.select().from(productVariant).where(eq(productVariant.productId, id)).orderBy(asc(productVariant.createdAt)),
  ]);
  return { ...found, images, variants };
}

export type ProductForEdit = NonNullable<Awaited<ReturnType<typeof getProductForEdit>>>;

export async function listCategoriesAdmin() {
  return db
    .select({
      id: category.id,
      name: category.name,
      slug: category.slug,
      isActive: category.isActive,
      sortOrder: category.sortOrder,
      products: sql<number>`(SELECT count(*) FROM "product" p WHERE p.category_id = "category"."id")`.mapWith(Number),
    })
    .from(category)
    .orderBy(asc(category.sortOrder), asc(category.name));
}

export async function listSizeCharts() {
  return db.select().from(sizeChart).orderBy(asc(sizeChart.name));
}
