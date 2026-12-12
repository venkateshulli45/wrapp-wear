import { relations, sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

/** Mirror of 004_catalog.sql. */

const tz = { withTimezone: true } as const;

export const productStatus = pgEnum('product_status', ['draft', 'active', 'archived']);
export type ProductStatus = (typeof productStatus.enumValues)[number];

export const category = pgTable('category', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  parentId: uuid('parent_id').references((): AnyPgColumn => category.id, { onDelete: 'set null' }),
  sortOrder: integer('sort_order').default(0).notNull(),
  isActive: boolean('is_active').default(true).notNull(),
  createdAt: timestamp('created_at', tz).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', tz).defaultNow().notNull(),
});

export type SizeChartRow = Record<string, string>;

export const sizeChart = pgTable(
  'size_chart',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull(),
    unit: text('unit').default('in').notNull(),
    columns: jsonb('columns').$type<string[]>().default([]).notNull(),
    rows: jsonb('rows').$type<SizeChartRow[]>().default([]).notNull(),
    howToMeasure: text('how_to_measure'),
    createdAt: timestamp('created_at', tz).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', tz).defaultNow().notNull(),
  },
  (table) => [check('size_chart_unit_check', sql`${table.unit} IN ('in', 'cm')`)],
);

export const product = pgTable(
  'product',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    description: text('description').default('').notNull(),
    fabricDetails: text('fabric_details').default('').notNull(),
    washCare: text('wash_care').default('').notNull(),
    categoryId: uuid('category_id').references(() => category.id, { onDelete: 'set null' }),
    sizeChartId: uuid('size_chart_id').references(() => sizeChart.id, { onDelete: 'set null' }),
    mrpPaise: integer('mrp_paise').notNull(),
    pricePaise: integer('price_paise').notNull(),
    status: productStatus('status').default('draft').notNull(),
    isNewArrival: boolean('is_new_arrival').default(false).notNull(),
    isBestSeller: boolean('is_best_seller').default(false).notNull(),
    hsnCode: text('hsn_code'),
    gstRate: integer('gst_rate').default(5).notNull(),
    weightGrams: integer('weight_grams').default(400).notNull(),
    createdAt: timestamp('created_at', tz).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', tz).defaultNow().notNull(),
  },
  (table) => [
    index('product_status_idx').on(table.status),
    index('product_category_idx').on(table.categoryId),
    check('product_mrp_paise_check', sql`${table.mrpPaise} >= 0`),
    check('product_price_paise_check', sql`${table.pricePaise} >= 0 AND ${table.pricePaise} <= ${table.mrpPaise}`),
    check('product_gst_rate_check', sql`${table.gstRate} BETWEEN 0 AND 28`),
    check('product_weight_grams_check', sql`${table.weightGrams} > 0`),
  ],
);

export const productImage = pgTable(
  'product_image',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    productId: uuid('product_id')
      .notNull()
      .references(() => product.id, { onDelete: 'cascade' }),
    url: text('url').notNull(),
    alt: text('alt').default('').notNull(),
    sortOrder: integer('sort_order').default(0).notNull(),
  },
  (table) => [index('product_image_product_idx').on(table.productId)],
);

export const productVariant = pgTable(
  'product_variant',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    productId: uuid('product_id')
      .notNull()
      .references(() => product.id, { onDelete: 'cascade' }),
    size: text('size').notNull(),
    color: text('color'),
    sku: text('sku').notNull().unique(),
    stockQty: integer('stock_qty').default(0).notNull(),
    priceOverridePaise: integer('price_override_paise'),
    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at', tz).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', tz).defaultNow().notNull(),
  },
  (table) => [
    index('product_variant_product_idx').on(table.productId),
    check('product_variant_stock_qty_check', sql`${table.stockQty} >= 0`),
    check('product_variant_price_override_paise_check', sql`${table.priceOverridePaise} >= 0`),
  ],
);

export const categoryRelations = relations(category, ({ one, many }) => ({
  parent: one(category, { fields: [category.parentId], references: [category.id], relationName: 'children' }),
  children: many(category, { relationName: 'children' }),
  products: many(product),
}));

export const productRelations = relations(product, ({ one, many }) => ({
  category: one(category, { fields: [product.categoryId], references: [category.id] }),
  sizeChart: one(sizeChart, { fields: [product.sizeChartId], references: [sizeChart.id] }),
  images: many(productImage),
  variants: many(productVariant),
}));

export const productImageRelations = relations(productImage, ({ one }) => ({
  product: one(product, { fields: [productImage.productId], references: [product.id] }),
}));

export const productVariantRelations = relations(productVariant, ({ one }) => ({
  product: one(product, { fields: [productVariant.productId], references: [product.id] }),
}));
