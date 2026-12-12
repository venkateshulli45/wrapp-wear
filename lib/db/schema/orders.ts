import { relations, sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgSequence,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { user } from './auth';
import { productVariant } from './catalog';
import { coupon } from './marketing';

/**
 * Mirror of 007_orders_payments.sql and 008_shipping_returns.sql. Kept in one file
 * because refunds, returns and shipments reference each other.
 */

const tz = { withTimezone: true } as const;

export const orderStatus = pgEnum('order_status', [
  'pending_payment',
  'payment_failed',
  'confirmed',
  'packed',
  'shipped',
  'in_transit',
  'out_for_delivery',
  'delivered',
  'cancelled',
  'rto_initiated',
  'rto_delivered',
  'returned',
]);
export const paymentMethod = pgEnum('payment_method', ['prepaid', 'cod']);
export const paymentStatus = pgEnum('payment_status', [
  'pending',
  'paid',
  'failed',
  'refunded',
  'partially_refunded',
  'cod_pending',
  'cod_collected',
]);
export const orderEventSource = pgEnum('order_event_source', ['admin', 'customer', 'system', 'cashfree', 'delhivery']);
export const deliveryZone = pgEnum('delivery_zone', ['A', 'B']);
export const paymentAttemptStatus = pgEnum('payment_attempt_status', [
  'created',
  'pending',
  'success',
  'failed',
  'cancelled',
]);
export const refundMode = pgEnum('refund_mode', ['instant_upi', 'standard', 'cashgram']);
export const refundStatus = pgEnum('refund_status', ['pending', 'processing', 'succeeded', 'failed']);
export const shipmentDirection = pgEnum('shipment_direction', ['forward', 'return']);
export const carrier = pgEnum('carrier', ['delhivery', 'local']);
export const returnStatus = pgEnum('return_status', [
  'requested',
  'approved',
  'rejected',
  'pickup_scheduled',
  'picked_up',
  'received',
  'refunded',
]);

export type OrderStatus = (typeof orderStatus.enumValues)[number];
export type PaymentMethod = (typeof paymentMethod.enumValues)[number];
export type PaymentStatus = (typeof paymentStatus.enumValues)[number];
export type OrderEventSource = (typeof orderEventSource.enumValues)[number];
export type DeliveryZone = (typeof deliveryZone.enumValues)[number];
export type RefundMode = (typeof refundMode.enumValues)[number];
export type RefundStatus = (typeof refundStatus.enumValues)[number];
export type ReturnStatus = (typeof returnStatus.enumValues)[number];
export type ShipmentDirection = (typeof shipmentDirection.enumValues)[number];
export type Carrier = (typeof carrier.enumValues)[number];

export const orderNumberSeq = pgSequence('order_number_seq');

export type ShippingAddress = {
  fullName: string;
  phone: string;
  line1: string;
  line2?: string | null;
  landmark?: string | null;
  city: string;
  district: string;
  state: string;
  pincode: string;
};

export const order = pgTable(
  'order',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orderNumber: text('order_number').notNull().unique(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'restrict' }),
    status: orderStatus('status').default('pending_payment').notNull(),
    paymentMethod: paymentMethod('payment_method').notNull(),
    paymentStatus: paymentStatus('payment_status').default('pending').notNull(),
    subtotalPaise: integer('subtotal_paise').notNull(),
    discountPaise: integer('discount_paise').default(0).notNull(),
    shippingPaise: integer('shipping_paise').default(0).notNull(),
    codFeePaise: integer('cod_fee_paise').default(0).notNull(),
    totalPaise: integer('total_paise').notNull(),
    couponId: uuid('coupon_id').references(() => coupon.id, { onDelete: 'set null' }),
    shippingAddress: jsonb('shipping_address').$type<ShippingAddress>().notNull(),
    customerName: text('customer_name').notNull(),
    customerPhone: text('customer_phone').notNull(),
    district: text('district').notNull(),
    zone: deliveryZone('zone'),
    placedAt: timestamp('placed_at', tz).defaultNow().notNull(),
    deliveredAt: timestamp('delivered_at', tz),
    cancelledAt: timestamp('cancelled_at', tz),
    cancelReason: text('cancel_reason'),
    internalNotes: text('internal_notes').default('').notNull(),
    updatedAt: timestamp('updated_at', tz).defaultNow().notNull(),
  },
  (table) => [
    index('order_status_placed_idx').on(table.status, table.placedAt),
    index('order_user_idx').on(table.userId),
    index('order_customer_phone_idx').on(table.customerPhone),
    index('order_placed_idx').on(table.placedAt),
    check(
      'order_amounts_check',
      sql`${table.subtotalPaise} >= 0 AND ${table.discountPaise} >= 0 AND ${table.shippingPaise} >= 0 AND ${table.codFeePaise} >= 0 AND ${table.totalPaise} >= 0`,
    ),
  ],
);

export const orderItem = pgTable(
  'order_item',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => order.id, { onDelete: 'cascade' }),
    variantId: uuid('variant_id')
      .notNull()
      .references(() => productVariant.id, { onDelete: 'restrict' }),
    productName: text('product_name').notNull(),
    size: text('size').notNull(),
    sku: text('sku').notNull(),
    imageUrl: text('image_url'),
    unitPricePaise: integer('unit_price_paise').notNull(),
    quantity: integer('quantity').notNull(),
    lineTotalPaise: integer('line_total_paise').notNull(),
  },
  (table) => [
    index('order_item_order_idx').on(table.orderId),
    check('order_item_quantity_check', sql`${table.quantity} > 0`),
    check('order_item_amounts_check', sql`${table.unitPricePaise} >= 0 AND ${table.lineTotalPaise} >= 0`),
  ],
);

export const orderStatusHistory = pgTable(
  'order_status_history',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => order.id, { onDelete: 'cascade' }),
    fromStatus: orderStatus('from_status'),
    toStatus: orderStatus('to_status').notNull(),
    source: orderEventSource('source').notNull(),
    actorUserId: text('actor_user_id').references(() => user.id, { onDelete: 'set null' }),
    note: text('note'),
    createdAt: timestamp('created_at', tz).defaultNow().notNull(),
  },
  (table) => [index('order_status_history_order_idx').on(table.orderId, table.createdAt)],
);

export const payment = pgTable(
  'payment',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => order.id, { onDelete: 'restrict' }),
    provider: text('provider').default('cashfree').notNull(),
    providerOrderId: text('provider_order_id'),
    providerPaymentId: text('provider_payment_id'),
    method: text('method'),
    amountPaise: integer('amount_paise').notNull(),
    status: paymentAttemptStatus('status').default('created').notNull(),
    raw: jsonb('raw'),
    createdAt: timestamp('created_at', tz).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', tz).defaultNow().notNull(),
  },
  (table) => [
    index('payment_order_idx').on(table.orderId),
    index('payment_provider_order_idx').on(table.providerOrderId),
    check('payment_amount_paise_check', sql`${table.amountPaise} >= 0`),
  ],
);

export const couponRedemption = pgTable(
  'coupon_redemption',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    couponId: uuid('coupon_id')
      .notNull()
      .references(() => coupon.id, { onDelete: 'restrict' }),
    orderId: uuid('order_id')
      .notNull()
      .references(() => order.id, { onDelete: 'cascade' }),
    userId: text('user_id').references(() => user.id, { onDelete: 'set null' }),
    discountPaise: integer('discount_paise').notNull(),
    createdAt: timestamp('created_at', tz).defaultNow().notNull(),
  },
  (table) => [
    unique('coupon_redemption_order_coupon_unique').on(table.orderId, table.couponId),
    index('coupon_redemption_coupon_user_idx').on(table.couponId, table.userId),
    check('coupon_redemption_discount_paise_check', sql`${table.discountPaise} >= 0`),
  ],
);

export const returnRequest = pgTable(
  'return_request',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => order.id, { onDelete: 'restrict' }),
    userId: text('user_id').references(() => user.id, { onDelete: 'set null' }),
    status: returnStatus('status').default('requested').notNull(),
    reason: text('reason').notNull(),
    customerNote: text('customer_note'),
    qcPassed: boolean('qc_passed'),
    refundMode: refundMode('refund_mode'),
    createdAt: timestamp('created_at', tz).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', tz).defaultNow().notNull(),
  },
  (table) => [index('return_request_order_idx').on(table.orderId), index('return_request_status_idx').on(table.status)],
);

export const returnItem = pgTable(
  'return_item',
  {
    returnRequestId: uuid('return_request_id')
      .notNull()
      .references(() => returnRequest.id, { onDelete: 'cascade' }),
    orderItemId: uuid('order_item_id')
      .notNull()
      .references(() => orderItem.id, { onDelete: 'restrict' }),
    quantity: integer('quantity').notNull(),
  },
  (table) => [
    primaryKey({ name: 'return_item_pk', columns: [table.returnRequestId, table.orderItemId] }),
    check('return_item_quantity_check', sql`${table.quantity} > 0`),
  ],
);

export const refund = pgTable(
  'refund',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => order.id, { onDelete: 'restrict' }),
    paymentId: uuid('payment_id').references(() => payment.id, { onDelete: 'set null' }),
    returnRequestId: uuid('return_request_id').references(() => returnRequest.id, { onDelete: 'set null' }),
    amountPaise: integer('amount_paise').notNull(),
    mode: refundMode('mode').notNull(),
    providerRefundId: text('provider_refund_id'),
    status: refundStatus('status').default('pending').notNull(),
    initiatedBy: text('initiated_by').references(() => user.id, { onDelete: 'set null' }),
    initiatedAt: timestamp('initiated_at', tz).defaultNow().notNull(),
    completedAt: timestamp('completed_at', tz),
    failureReason: text('failure_reason'),
  },
  (table) => [
    index('refund_order_idx').on(table.orderId),
    check('refund_amount_paise_check', sql`${table.amountPaise} > 0`),
  ],
);

export const shipment = pgTable(
  'shipment',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => order.id, { onDelete: 'restrict' }),
    returnRequestId: uuid('return_request_id').references(() => returnRequest.id, { onDelete: 'set null' }),
    direction: shipmentDirection('direction').default('forward').notNull(),
    carrier: carrier('carrier').default('delhivery').notNull(),
    awb: text('awb').unique(),
    status: text('status').default('created').notNull(),
    lastScanStatus: text('last_scan_status'),
    lastScanLocation: text('last_scan_location'),
    lastScanAt: timestamp('last_scan_at', tz),
    expectedDeliveryDate: date('expected_delivery_date'),
    labelUrl: text('label_url'),
    codAmountPaise: integer('cod_amount_paise').default(0).notNull(),
    weightGrams: integer('weight_grams'),
    createdAt: timestamp('created_at', tz).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', tz).defaultNow().notNull(),
  },
  (table) => [
    index('shipment_order_idx').on(table.orderId),
    check('shipment_cod_amount_paise_check', sql`${table.codAmountPaise} >= 0`),
  ],
);

export const shipmentEvent = pgTable(
  'shipment_event',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    shipmentId: uuid('shipment_id')
      .notNull()
      .references(() => shipment.id, { onDelete: 'cascade' }),
    status: text('status').notNull(),
    statusCode: text('status_code').default('').notNull(),
    location: text('location'),
    scannedAt: timestamp('scanned_at', tz).notNull(),
    raw: jsonb('raw'),
    createdAt: timestamp('created_at', tz).defaultNow().notNull(),
  },
  (table) => [unique('shipment_event_unique').on(table.shipmentId, table.scannedAt, table.statusCode)],
);

export const pincodeServiceability = pgTable(
  'pincode_serviceability',
  {
    pincode: text('pincode').primaryKey(),
    isServiceable: boolean('is_serviceable').notNull(),
    codAvailable: boolean('cod_available').default(false).notNull(),
    prepaidAvailable: boolean('prepaid_available').default(false).notNull(),
    district: text('district'),
    zone: deliveryZone('zone'),
    checkedAt: timestamp('checked_at', tz).defaultNow().notNull(),
  },
  (table) => [check('pincode_serviceability_pincode_check', sql`${table.pincode} ~ '^[1-9][0-9]{5}$'`)],
);

export const orderRelations = relations(order, ({ one, many }) => ({
  customer: one(user, { fields: [order.userId], references: [user.id] }),
  coupon: one(coupon, { fields: [order.couponId], references: [coupon.id] }),
  items: many(orderItem),
  history: many(orderStatusHistory),
  payments: many(payment),
  refunds: many(refund),
  shipments: many(shipment),
  returns: many(returnRequest),
}));

export const orderItemRelations = relations(orderItem, ({ one }) => ({
  order: one(order, { fields: [orderItem.orderId], references: [order.id] }),
  variant: one(productVariant, { fields: [orderItem.variantId], references: [productVariant.id] }),
}));

export const orderStatusHistoryRelations = relations(orderStatusHistory, ({ one }) => ({
  order: one(order, { fields: [orderStatusHistory.orderId], references: [order.id] }),
  actor: one(user, { fields: [orderStatusHistory.actorUserId], references: [user.id] }),
}));

export const paymentRelations = relations(payment, ({ one }) => ({
  order: one(order, { fields: [payment.orderId], references: [order.id] }),
}));

export const refundRelations = relations(refund, ({ one }) => ({
  order: one(order, { fields: [refund.orderId], references: [order.id] }),
  payment: one(payment, { fields: [refund.paymentId], references: [payment.id] }),
  returnRequest: one(returnRequest, { fields: [refund.returnRequestId], references: [returnRequest.id] }),
}));

export const returnRequestRelations = relations(returnRequest, ({ one, many }) => ({
  order: one(order, { fields: [returnRequest.orderId], references: [order.id] }),
  items: many(returnItem),
}));

export const returnItemRelations = relations(returnItem, ({ one }) => ({
  returnRequest: one(returnRequest, { fields: [returnItem.returnRequestId], references: [returnRequest.id] }),
  orderItem: one(orderItem, { fields: [returnItem.orderItemId], references: [orderItem.id] }),
}));

export const shipmentRelations = relations(shipment, ({ one, many }) => ({
  order: one(order, { fields: [shipment.orderId], references: [order.id] }),
  events: many(shipmentEvent),
}));

export const shipmentEventRelations = relations(shipmentEvent, ({ one }) => ({
  shipment: one(shipment, { fields: [shipmentEvent.shipmentId], references: [shipment.id] }),
}));
