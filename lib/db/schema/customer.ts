import { relations, sql } from 'drizzle-orm';
import { boolean, check, index, integer, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { user } from './auth';
import { product, productVariant } from './catalog';

/** Mirror of 005_customer.sql. */

const tz = { withTimezone: true } as const;

export const address = pgTable(
  'address',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    fullName: text('full_name').notNull(),
    phone: text('phone').notNull(),
    line1: text('line1').notNull(),
    line2: text('line2'),
    landmark: text('landmark'),
    city: text('city').notNull(),
    district: text('district').notNull(),
    state: text('state').default('Andhra Pradesh').notNull(),
    pincode: text('pincode').notNull(),
    isDefault: boolean('is_default').default(false).notNull(),
    createdAt: timestamp('created_at', tz).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', tz).defaultNow().notNull(),
  },
  (table) => [
    index('address_user_idx').on(table.userId),
    check('address_pincode_check', sql`${table.pincode} ~ '^[1-9][0-9]{5}$'`),
  ],
);

export const wishlistItem = pgTable(
  'wishlist_item',
  {
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    productId: uuid('product_id')
      .notNull()
      .references(() => product.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', tz).defaultNow().notNull(),
  },
  (table) => [primaryKey({ name: 'wishlist_item_pk', columns: [table.userId, table.productId] })],
);

export const cartItem = pgTable(
  'cart_item',
  {
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    variantId: uuid('variant_id')
      .notNull()
      .references(() => productVariant.id, { onDelete: 'cascade' }),
    quantity: integer('quantity').notNull(),
    createdAt: timestamp('created_at', tz).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', tz).defaultNow().notNull(),
  },
  (table) => [
    primaryKey({ name: 'cart_item_pk', columns: [table.userId, table.variantId] }),
    check('cart_item_quantity_check', sql`${table.quantity} BETWEEN 1 AND 10`),
  ],
);

export const addressRelations = relations(address, ({ one }) => ({
  user: one(user, { fields: [address.userId], references: [user.id] }),
}));
