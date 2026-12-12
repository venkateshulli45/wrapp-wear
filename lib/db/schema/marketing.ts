import { sql } from 'drizzle-orm';
import { boolean, check, integer, pgEnum, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { user } from './auth';

/** Mirror of 006_marketing_content.sql. */

const tz = { withTimezone: true } as const;

export const couponKind = pgEnum('coupon_kind', ['percent', 'flat']);
export const bannerPlacement = pgEnum('banner_placement', ['home_hero', 'home_strip']);

export const coupon = pgTable(
  'coupon',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    code: text('code').notNull().unique(),
    description: text('description').default('').notNull(),
    kind: couponKind('kind').notNull(),
    value: integer('value').notNull(),
    maxDiscountPaise: integer('max_discount_paise'),
    minOrderPaise: integer('min_order_paise').default(0).notNull(),
    startsAt: timestamp('starts_at', tz),
    endsAt: timestamp('ends_at', tz),
    usageLimit: integer('usage_limit'),
    perUserLimit: integer('per_user_limit'),
    usedCount: integer('used_count').default(0).notNull(),
    prepaidOnly: boolean('prepaid_only').default(false).notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at', tz).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', tz).defaultNow().notNull(),
  },
  (table) => [
    check('coupon_code_upper_check', sql`${table.code} = upper(${table.code})`),
    check('coupon_value_check', sql`${table.value} > 0 AND (${table.kind} <> 'percent' OR ${table.value} <= 100)`),
    check('coupon_max_discount_paise_check', sql`${table.maxDiscountPaise} >= 0`),
    check('coupon_min_order_paise_check', sql`${table.minOrderPaise} >= 0`),
    check('coupon_used_count_check', sql`${table.usedCount} >= 0`),
  ],
);

export const banner = pgTable('banner', {
  id: uuid('id').primaryKey().defaultRandom(),
  title: text('title').notNull(),
  subtitle: text('subtitle'),
  imageUrl: text('image_url').notNull(),
  linkUrl: text('link_url'),
  placement: bannerPlacement('placement').default('home_hero').notNull(),
  startsAt: timestamp('starts_at', tz),
  endsAt: timestamp('ends_at', tz),
  sortOrder: integer('sort_order').default(0).notNull(),
  isActive: boolean('is_active').default(true).notNull(),
  createdAt: timestamp('created_at', tz).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', tz).defaultNow().notNull(),
});

export const cmsPage = pgTable('cms_page', {
  slug: text('slug').primaryKey(),
  title: text('title').notNull(),
  bodyMarkdown: text('body_markdown').default('').notNull(),
  updatedBy: text('updated_by').references(() => user.id, { onDelete: 'set null' }),
  updatedAt: timestamp('updated_at', tz).defaultNow().notNull(),
});
