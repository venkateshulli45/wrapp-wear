import 'server-only';
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { order, orderItem, orderStatusHistory, shipment } from '@/lib/db/schema';
import { formatINR } from '@/lib/format';
import { transitionOrder } from '@/lib/orders/transition';
import { normalizeIndianMobile } from '@/lib/phone';
import { GuardError } from '@/lib/users/guards';

export async function listCustomerOrders(userId: string) {
  return db
    .select({
      orderNumber: order.orderNumber,
      status: order.status,
      totalPaise: order.totalPaise,
      placedAt: order.placedAt,
      paymentMethod: order.paymentMethod,
      // Outer references spelled out: Drizzle drops table names inside select lists.
      itemCount:
        sql<number>`(SELECT coalesce(sum(oi.quantity), 0) FROM "order_item" oi WHERE oi.order_id = "order"."id")`.mapWith(
          Number,
        ),
      firstItemName: sql<string>`(SELECT oi.product_name FROM "order_item" oi WHERE oi.order_id = "order"."id" ORDER BY oi.id LIMIT 1)`,
      firstItemImage: sql<
        string | null
      >`(SELECT oi.image_url FROM "order_item" oi WHERE oi.order_id = "order"."id" ORDER BY oi.id LIMIT 1)`,
    })
    .from(order)
    .where(eq(order.userId, userId))
    .orderBy(desc(order.placedAt))
    .limit(100);
}

async function loadOrderView(where: ReturnType<typeof and>) {
  const [found] = await db.select().from(order).where(where);
  if (!found) return null;
  const [items, history, shipments] = await Promise.all([
    db.select().from(orderItem).where(eq(orderItem.orderId, found.id)),
    db
      .select({ toStatus: orderStatusHistory.toStatus, createdAt: orderStatusHistory.createdAt })
      .from(orderStatusHistory)
      .where(eq(orderStatusHistory.orderId, found.id))
      .orderBy(asc(orderStatusHistory.createdAt)),
    db
      .select({
        awb: shipment.awb,
        carrier: shipment.carrier,
        lastScanStatus: shipment.lastScanStatus,
        lastScanLocation: shipment.lastScanLocation,
        lastScanAt: shipment.lastScanAt,
      })
      .from(shipment)
      .where(and(eq(shipment.orderId, found.id), eq(shipment.direction, 'forward')))
      .orderBy(desc(shipment.createdAt))
      .limit(1),
  ]);
  return {
    orderNumber: found.orderNumber,
    status: found.status,
    paymentMethod: found.paymentMethod,
    paymentStatus: found.paymentStatus,
    subtotalPaise: found.subtotalPaise,
    discountPaise: found.discountPaise,
    codFeePaise: found.codFeePaise,
    totalPaise: found.totalPaise,
    placedAt: found.placedAt,
    deliveredAt: found.deliveredAt,
    cancelReason: found.cancelReason,
    shippingAddress: found.shippingAddress,
    district: found.district,
    items: items.map((item) => ({
      id: item.id,
      productName: item.productName,
      size: item.size,
      imageUrl: item.imageUrl,
      quantity: item.quantity,
      lineTotalPaise: item.lineTotalPaise,
    })),
    history,
    shipment: shipments[0] ?? null,
  };
}

export type CustomerOrder = NonNullable<Awaited<ReturnType<typeof loadOrderView>>>;

/** The shopper's own order, or null for anyone else's. */
export async function getCustomerOrder(userId: string, orderNumber: string) {
  return loadOrderView(and(eq(order.orderNumber, orderNumber), eq(order.userId, userId)));
}

/**
 * Track Order without signing in: the order number plus the mobile number it was placed with.
 * Order numbers run in sequence, so this shows progress only, never the shopper's name, address,
 * items or amounts; those are on My orders after signing in.
 */
export async function trackOrder(orderNumber: string, mobile: string) {
  const phone = normalizeIndianMobile(mobile);
  if (!phone || !orderNumber.trim()) return null;
  // Order numbers are matched without caring about letter case (people type "ww-2026-…").
  const full = await loadOrderView(
    and(sql`upper(${order.orderNumber}) = ${orderNumber.trim().toUpperCase()}`, eq(order.customerPhone, phone)),
  );
  if (!full) return null;
  return {
    orderNumber: full.orderNumber,
    status: full.status,
    placedAt: full.placedAt,
    cancelReason: full.cancelReason,
    district: full.district,
    itemCount: full.items.reduce((sum, item) => sum + item.quantity, 0),
    history: full.history,
    shipment: full.shipment,
  };
}

export type TrackedOrder = NonNullable<Awaited<ReturnType<typeof trackOrder>>>;

const CANCELLABLE = ['pending_payment', 'confirmed'] as const;

/** Shoppers may cancel until the order is packed (permission matrix "cancel own"). */
export async function cancelOwnOrderCore(
  userId: string,
  input: { orderNumber: string; reason: string },
): Promise<void> {
  const [found] = await db
    .select()
    .from(order)
    .where(and(eq(order.orderNumber, input.orderNumber), eq(order.userId, userId)));
  if (!found) throw new GuardError('We couldn’t find that order.');
  if (!(CANCELLABLE as readonly string[]).includes(found.status)) {
    throw new GuardError('This order is already packed, so it can’t be cancelled here. Contact us.');
  }
  const reason = input.reason.trim().slice(0, 300) || 'Cancelled by the customer';
  await transitionOrder({
    orderId: found.id,
    to: 'cancelled',
    expectedFrom: found.status,
    source: 'customer',
    actor: { userId },
    note: reason,
    inTransaction:
      found.paymentStatus === 'paid'
        ? async (tx) => {
            const note = `Customer cancelled after paying online. Refund ${formatINR(found.totalPaise)}.`;
            await tx
              .update(order)
              .set({
                internalNotes: sql`CASE WHEN ${order.internalNotes} = '' THEN ${note} ELSE ${order.internalNotes} || E'\n' || ${note} END`,
              })
              .where(eq(order.id, found.id));
          }
        : undefined,
  });
}
