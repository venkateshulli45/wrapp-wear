import 'server-only';
import { createHash } from 'node:crypto';
import { and, asc, desc, eq, gt, like, lt, max, or } from 'drizzle-orm';
import { z } from 'zod';
import { type AuditActor, recordAudit } from '@/lib/audit';
import { db, type Tx } from '@/lib/db';
import { category, product, productImage, productVariant, sizeChart } from '@/lib/db/schema';
import { rupeesToPaise } from '@/lib/money';
import type { Role } from '@/lib/permissions';
import { GuardError } from '@/lib/users/guards';
import { publishProblems, slugify } from './rules';

/** Creating and publishing products (spec: catalog:manage roles; drafts until published). */

export type CatalogCtx = { staff: { id: string; role: Role }; actor: AuditActor };

export type VariantInput = {
  id?: string;
  size: string;
  color?: string | null;
  stockQty: number;
  /** The stock shown when the editor opened; sales since then are kept (see writeVariants). */
  loadedStockQty?: number;
  priceOverrideRupees?: string;
  isActive: boolean;
};

export type ProductInput = {
  name: string;
  categoryId: string | null;
  sizeChartId: string | null;
  description: string;
  fabricDetails: string;
  washCare: string;
  mrpRupees: string;
  priceRupees: string;
  isNewArrival: boolean;
  isBestSeller: boolean;
  hsnCode: string;
  gstRate: number;
  weightGrams: number;
  variants: VariantInput[];
};

function paise(value: string, message: string): number {
  const amount = rupeesToPaise(value);
  if (amount === null) throw new GuardError(message);
  return amount;
}

function parseProduct(input: ProductInput) {
  const name = input.name.trim();
  if (!name) throw new GuardError('Give the product a name.');
  if (name.length > 120) throw new GuardError('Keep the name under 120 characters.');
  const mrpPaise = paise(input.mrpRupees, 'Enter the MRP in rupees, like 1999.');
  const pricePaise = paise(input.priceRupees, 'Enter the selling price in rupees, like 1499.');
  if (pricePaise > mrpPaise) throw new GuardError('The selling price can’t be more than the MRP.');
  if (!Number.isInteger(input.gstRate) || input.gstRate < 0 || input.gstRate > 28) {
    throw new GuardError('GST rate must be a whole number from 0 to 28.');
  }
  if (!Number.isInteger(input.weightGrams) || input.weightGrams <= 0)
    throw new GuardError('Enter the weight in grams.');

  const seen = new Set<string>();
  const variants = input.variants.map((variant) => {
    const size = variant.size.trim().toUpperCase();
    if (!size) throw new GuardError('Every size needs a name, like M or 32.');
    const key = `${size}|${variant.color?.trim() ?? ''}`;
    if (seen.has(key)) throw new GuardError(`Size ${size} is listed twice.`);
    seen.add(key);
    if (!Number.isInteger(variant.stockQty) || variant.stockQty < 0) {
      throw new GuardError(`Stock for size ${size} must be 0 or more.`);
    }
    const override = variant.priceOverrideRupees?.trim()
      ? paise(variant.priceOverrideRupees, `Enter the price for size ${size} in rupees.`)
      : null;
    return {
      id: variant.id,
      size,
      color: variant.color?.trim() || null,
      stockQty: variant.stockQty,
      loadedStockQty: variant.loadedStockQty,
      override,
      isActive: variant.isActive,
    };
  });

  return {
    values: {
      name,
      categoryId: input.categoryId || null,
      sizeChartId: input.sizeChartId || null,
      description: input.description.trim(),
      fabricDetails: input.fabricDetails.trim(),
      washCare: input.washCare.trim(),
      mrpPaise,
      pricePaise,
      isNewArrival: input.isNewArrival,
      isBestSeller: input.isBestSeller,
      hsnCode: input.hsnCode.trim() || null,
      gstRate: input.gstRate,
      weightGrams: input.weightGrams,
    },
    variants,
  };
}

async function uniqueSlug(tx: Tx, base: string): Promise<string> {
  const root = base || 'product';
  const taken = new Set(
    (
      await tx
        .select({ slug: product.slug })
        .from(product)
        .where(or(eq(product.slug, root), like(product.slug, `${root}-%`)))
    ).map((row) => row.slug),
  );
  if (!taken.has(root)) return root;
  for (let n = 2; ; n++) if (!taken.has(`${root}-${n}`)) return `${root}-${n}`;
}

async function uniqueSku(tx: Tx, slug: string, size: string, color: string | null): Promise<string> {
  const code = createHash('sha1').update(slug).digest('hex').slice(0, 6).toUpperCase();
  const base = `WW-${code}-${size}${color ? `-${slugify(color).toUpperCase()}` : ''}`.replace(/[^A-Z0-9-]/g, '');
  for (let n = 1; ; n++) {
    const sku = n === 1 ? base : `${base}-${n}`;
    const [taken] = await tx.select({ id: productVariant.id }).from(productVariant).where(eq(productVariant.sku, sku));
    if (!taken) return sku;
  }
}

async function writeVariants(
  tx: Tx,
  productId: string,
  slug: string,
  variants: ReturnType<typeof parseProduct>['variants'],
) {
  // Locked, so a sale can't slip in between the stock check below and the write.
  const existing = await tx.select().from(productVariant).where(eq(productVariant.productId, productId)).for('update');
  const kept = new Set<string>();
  for (const variant of variants) {
    const match =
      (variant.id && existing.find((row) => row.id === variant.id)) ||
      existing.find((row) => row.size === variant.size && (row.color ?? null) === variant.color);
    const values = {
      size: variant.size,
      color: variant.color,
      stockQty: variant.stockQty,
      priceOverridePaise: variant.override,
      isActive: variant.isActive,
      updatedAt: new Date(),
    };
    if (match) {
      kept.add(match.id);
      // Orders keep selling while staff edit. Stock left as it was loaded keeps today's number;
      // stock edited from a number that has since changed is refused rather than undoing sales.
      const loaded = variant.loadedStockQty;
      let stockQty = variant.stockQty;
      if (loaded !== undefined && match.stockQty !== loaded) {
        if (variant.stockQty !== loaded) {
          throw new GuardError(
            `Stock for size ${variant.size} changed to ${match.stockQty} while you were editing. Check it and save again.`,
          );
        }
        stockQty = match.stockQty;
      }
      await tx
        .update(productVariant)
        .set({ ...values, stockQty })
        .where(eq(productVariant.id, match.id));
    } else {
      await tx
        .insert(productVariant)
        .values({ productId, sku: await uniqueSku(tx, slug, variant.size, variant.color), ...values });
    }
  }
  // Sizes removed from the form are switched off, never deleted: past orders point at them.
  for (const row of existing) {
    if (!kept.has(row.id) && row.isActive) {
      await tx
        .update(productVariant)
        .set({ isActive: false, updatedAt: new Date() })
        .where(eq(productVariant.id, row.id));
    }
  }
}

export async function createProductCore(ctx: CatalogCtx, input: ProductInput): Promise<{ id: string }> {
  const parsed = parseProduct(input);
  return db.transaction(async (tx) => {
    const slug = await uniqueSlug(tx, slugify(parsed.values.name));
    const [created] = await tx
      .insert(product)
      .values({ ...parsed.values, slug, status: 'draft' })
      .returning({ id: product.id });
    await writeVariants(tx, created.id, slug, parsed.variants);
    await recordAudit(tx, {
      actor: ctx.actor,
      action: 'product.created',
      entityType: 'product',
      entityId: created.id,
      after: { name: parsed.values.name, slug },
    });
    return { id: created.id };
  });
}

export async function updateProductCore(ctx: CatalogCtx, input: ProductInput & { id: string }): Promise<void> {
  const parsed = parseProduct(input);
  await db.transaction(async (tx) => {
    const [current] = await tx.select().from(product).where(eq(product.id, input.id)).for('update');
    if (!current) throw new GuardError('That product no longer exists.');
    await tx
      .update(product)
      .set({ ...parsed.values, updatedAt: new Date() })
      .where(eq(product.id, input.id));
    await writeVariants(tx, input.id, current.slug, parsed.variants);
    await recordAudit(tx, {
      actor: ctx.actor,
      action: 'product.updated',
      entityType: 'product',
      entityId: input.id,
      before: { name: current.name, mrpPaise: current.mrpPaise, pricePaise: current.pricePaise },
      after: { name: parsed.values.name, mrpPaise: parsed.values.mrpPaise, pricePaise: parsed.values.pricePaise },
    });
  });
}

const STATUS_ACTIONS = {
  active: 'product.published',
  archived: 'product.hidden',
  draft: 'product.unpublished',
} as const;

export async function setProductStatusCore(
  ctx: CatalogCtx,
  input: { id: string; status: 'active' | 'draft' | 'archived' },
): Promise<void> {
  const status = z.enum(['active', 'draft', 'archived']).parse(input.status);
  await db.transaction(async (tx) => {
    const [current] = await tx.select().from(product).where(eq(product.id, input.id)).for('update');
    if (!current) throw new GuardError('That product no longer exists.');
    if (current.status === status) return;
    if (status === 'active') {
      const [images, variants] = await Promise.all([
        tx.select({ id: productImage.id }).from(productImage).where(eq(productImage.productId, input.id)),
        tx
          .select({ isActive: productVariant.isActive, stockQty: productVariant.stockQty })
          .from(productVariant)
          .where(eq(productVariant.productId, input.id)),
      ]);
      const problems = publishProblems({
        imageCount: images.length,
        pricePaise: current.pricePaise,
        mrpPaise: current.mrpPaise,
        description: current.description,
        variants,
      });
      if (problems.length > 0) throw new GuardError(problems.join(' '));
    }
    await tx.update(product).set({ status, updatedAt: new Date() }).where(eq(product.id, input.id));
    await recordAudit(tx, {
      actor: ctx.actor,
      action: STATUS_ACTIONS[status],
      entityType: 'product',
      entityId: input.id,
      before: { status: current.status },
      after: { status },
    });
  });
}

export async function addProductImageCore(
  ctx: CatalogCtx,
  input: { productId: string; url: string; alt: string },
): Promise<{ id: string }> {
  return db.transaction(async (tx) => {
    const [owner] = await tx.select({ name: product.name }).from(product).where(eq(product.id, input.productId));
    if (!owner) throw new GuardError('That product no longer exists.');
    const [{ top }] = await tx
      .select({ top: max(productImage.sortOrder) })
      .from(productImage)
      .where(eq(productImage.productId, input.productId));
    const [created] = await tx
      .insert(productImage)
      .values({
        productId: input.productId,
        url: input.url,
        alt: input.alt.trim() || owner.name,
        sortOrder: (top ?? -1) + 1,
      })
      .returning({ id: productImage.id });
    await recordAudit(tx, {
      actor: ctx.actor,
      action: 'product.photo_added',
      entityType: 'product',
      entityId: input.productId,
      after: { url: input.url },
    });
    return created;
  });
}

export async function removeProductImageCore(ctx: CatalogCtx, input: { imageId: string }): Promise<void> {
  await db.transaction(async (tx) => {
    const [image] = await tx.delete(productImage).where(eq(productImage.id, input.imageId)).returning();
    if (!image) throw new GuardError('That photo was already removed.');
    await recordAudit(tx, {
      actor: ctx.actor,
      action: 'product.photo_removed',
      entityType: 'product',
      entityId: image.productId,
      before: { url: image.url },
    });
  });
}

export async function moveProductImageCore(
  _ctx: CatalogCtx,
  input: { imageId: string; direction: 'up' | 'down' },
): Promise<void> {
  await db.transaction(async (tx) => {
    const [image] = await tx.select().from(productImage).where(eq(productImage.id, input.imageId)).for('update');
    if (!image) throw new GuardError('That photo was already removed.');
    const [neighbour] = await tx
      .select()
      .from(productImage)
      .where(
        and(
          eq(productImage.productId, image.productId),
          input.direction === 'up'
            ? lt(productImage.sortOrder, image.sortOrder)
            : gt(productImage.sortOrder, image.sortOrder),
        ),
      )
      .orderBy(input.direction === 'up' ? desc(productImage.sortOrder) : asc(productImage.sortOrder))
      .limit(1);
    if (!neighbour) return;
    await tx.update(productImage).set({ sortOrder: neighbour.sortOrder }).where(eq(productImage.id, image.id));
    await tx.update(productImage).set({ sortOrder: image.sortOrder }).where(eq(productImage.id, neighbour.id));
  });
}

export async function saveCategoryCore(
  ctx: CatalogCtx,
  input: { id?: string; name: string; isActive: boolean; sortOrder: number },
): Promise<{ id: string }> {
  const name = input.name.trim();
  if (!name) throw new GuardError('Give the category a name.');
  return db.transaction(async (tx) => {
    let id = input.id;
    if (id) {
      const updated = await tx
        .update(category)
        .set({ name, isActive: input.isActive, sortOrder: input.sortOrder, updatedAt: new Date() })
        .where(eq(category.id, id))
        .returning({ id: category.id });
      if (updated.length === 0) throw new GuardError('That category no longer exists.');
    } else {
      const base = slugify(name) || 'category';
      let slug = base;
      for (
        let n = 2;
        (await tx.select({ id: category.id }).from(category).where(eq(category.slug, slug))).length;
        n++
      ) {
        slug = `${base}-${n}`;
      }
      [{ id }] = await tx
        .insert(category)
        .values({ name, slug, isActive: input.isActive, sortOrder: input.sortOrder })
        .returning({ id: category.id });
    }
    await recordAudit(tx, {
      actor: ctx.actor,
      action: 'category.saved',
      entityType: 'category',
      entityId: id ?? null,
      after: { name },
    });
    return { id: id as string };
  });
}

export async function saveSizeChartCore(
  ctx: CatalogCtx,
  input: {
    id?: string;
    name: string;
    unit: 'in' | 'cm';
    columns: string[];
    rows: Record<string, string>[];
    howToMeasure: string;
  },
): Promise<{ id: string }> {
  const name = input.name.trim();
  if (!name) throw new GuardError('Give the size chart a name.');
  const columns = input.columns.map((column) => column.trim()).filter(Boolean);
  if (columns.length < 2) throw new GuardError('A size chart needs at least two columns, like Size and Chest.');
  const rows = input.rows
    .map((row) => Object.fromEntries(columns.map((column) => [column, (row[column] ?? '').trim()])))
    .filter((row) => Object.values(row).some(Boolean));
  const values = {
    name,
    unit: z.enum(['in', 'cm']).parse(input.unit),
    columns,
    rows,
    howToMeasure: input.howToMeasure.trim() || null,
    updatedAt: new Date(),
  };
  return db.transaction(async (tx) => {
    let id = input.id;
    if (id) await tx.update(sizeChart).set(values).where(eq(sizeChart.id, id));
    else [{ id }] = await tx.insert(sizeChart).values(values).returning({ id: sizeChart.id });
    await recordAudit(tx, {
      actor: ctx.actor,
      action: 'size_chart.saved',
      entityType: 'size_chart',
      entityId: id ?? null,
      after: { name },
    });
    return { id: id as string };
  });
}
