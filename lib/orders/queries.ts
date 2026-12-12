import 'server-only';
import {
  and,
  asc,
  count,
  desc,
  eq,
  exists,
  gte,
  ilike,
  inArray,
  lte,
  notInArray,
  or,
  type SQL,
  sql,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { db } from '@/lib/db';
import {
  order,
  orderItem,
  orderStatusHistory,
  payment,
  refund,
  returnRequest,
  shipment,
  shipmentEvent,
  user,
} from '@/lib/db/schema';
import { digitsOnly } from '@/lib/format';
import type { OrderFilters } from './filters';
import { type OrderStatus, STATUS_GROUP_KEYS, STATUS_GROUPS, type StatusGroup } from './state';
import { buildTimeline } from './timeline';

export const ORDERS_PAGE_SIZE = 25;
export const EXPORT_LIMIT = 5000;

const CLOSED_RETURNS = ['rejected', 'refunded'] as const;

const hasOpenReturn = exists(
  db
    .select({ one: sql`1` })
    .from(returnRequest)
    .where(and(eq(returnRequest.orderId, order.id), notInArray(returnRequest.status, [...CLOSED_RETURNS]))),
);

function groupCondition(group: StatusGroup): SQL {
  const statuses = inArray(order.status, [...STATUS_GROUPS[group]] as OrderStatus[]);
  return group === 'returns' ? (or(statuses, hasOpenReturn) as SQL) : statuses;
}

function searchCondition(q: string): SQL {
  const digits = digitsOnly(q);
  const matches: SQL[] = [
    ilike(order.orderNumber, `%${q}%`),
    exists(
      db
        .select({ one: sql`1` })
        .from(shipment)
        .where(and(eq(shipment.orderId, order.id), ilike(shipment.awb, `%${q}%`))),
    ),
  ];
  if (digits.length >= 4) {
    matches.push(sql`regexp_replace(${order.customerPhone}, '\\D', '', 'g') LIKE ${`%${digits}%`}`);
  }
  return or(...matches) as SQL;
}

function filterConditions(filters: OrderFilters, { includeGroup }: { includeGroup: boolean }): SQL | undefined {
  const conditions: SQL[] = [];
  if (includeGroup && filters.group !== 'all') conditions.push(groupCondition(filters.group));
  if (filters.q) conditions.push(searchCondition(filters.q));
  if (filters.paymentMethod) conditions.push(eq(order.paymentMethod, filters.paymentMethod));
  if (filters.paymentStatus) conditions.push(eq(order.paymentStatus, filters.paymentStatus));
  if (filters.zone) conditions.push(eq(order.zone, filters.zone));
  if (filters.district) conditions.push(eq(order.district, filters.district));
  if (filters.from) conditions.push(gte(order.placedAt, filters.from));
  if (filters.to) conditions.push(lte(order.placedAt, filters.to));
  return conditions.length ? and(...conditions) : undefined;
}

const latestForward = (column: 'awb' | 'last_scan_status' | 'carrier') =>
  sql<
    string | null
  >`(SELECT s.${sql.raw(column)}::text FROM "shipment" s WHERE s.order_id = "order"."id" AND s.direction = 'forward' ORDER BY s.created_at DESC LIMIT 1)`;

const listColumns = {
  id: order.id,
  orderNumber: order.orderNumber,
  placedAt: order.placedAt,
  customerName: order.customerName,
  customerPhone: order.customerPhone,
  district: order.district,
  zone: order.zone,
  totalPaise: order.totalPaise,
  paymentMethod: order.paymentMethod,
  paymentStatus: order.paymentStatus,
  status: order.status,
  // Outer references are spelled out: Drizzle drops table names on columns inside select lists.
  itemsCount:
    sql<number>`(SELECT coalesce(sum(oi.quantity), 0) FROM "order_item" oi WHERE oi.order_id = "order"."id")`.mapWith(
      Number,
    ),
  awb: latestForward('awb'),
  carrier: latestForward('carrier'),
  lastScanStatus: latestForward('last_scan_status'),
};

/** Group tab counts across all orders matching the other filters. */
async function countGroups(filters: OrderFilters): Promise<Record<StatusGroup, number>> {
  const base = filterConditions(filters, { includeGroup: false });
  const [byStatus, [{ openReturns }]] = await Promise.all([
    db.select({ status: order.status, value: count() }).from(order).where(base).groupBy(order.status),
    db
      .select({ openReturns: count() })
      .from(order)
      .where(and(base, hasOpenReturn, sql`${order.status} <> 'returned'`)),
  ]);
  const perStatus = new Map(byStatus.map((row) => [row.status, row.value]));
  const counts = Object.fromEntries(
    STATUS_GROUP_KEYS.map((group) => [
      group,
      STATUS_GROUPS[group].reduce((sum, status) => sum + (perStatus.get(status) ?? 0), 0),
    ]),
  ) as Record<StatusGroup, number>;
  counts.returns += openReturns;
  return counts;
}

export async function listOrders(filters: OrderFilters) {
  const where = filterConditions(filters, { includeGroup: true });
  const [rows, [{ total }], groupCounts] = await Promise.all([
    db
      .select(listColumns)
      .from(order)
      .where(where)
      .orderBy(desc(order.placedAt))
      .limit(ORDERS_PAGE_SIZE)
      .offset((filters.page - 1) * ORDERS_PAGE_SIZE),
    db.select({ total: count() }).from(order).where(where),
    countGroups(filters),
  ]);
  return { rows, total, groupCounts };
}

export type OrderListRow = Awaited<ReturnType<typeof listOrders>>['rows'][number];

/** Rows for the CSV export (same filters, newest first, capped). */
export async function exportOrders(filters: OrderFilters) {
  return db
    .select(listColumns)
    .from(order)
    .where(filterConditions(filters, { includeGroup: true }))
    .orderBy(desc(order.placedAt))
    .limit(EXPORT_LIMIT);
}

export async function listDistricts(): Promise<string[]> {
  const rows = await db.selectDistinct({ district: order.district }).from(order).orderBy(asc(order.district));
  return rows.map((row) => row.district);
}

export async function getOrderDetail(id: string) {
  const [found] = await db
    .select({ order, customerEmail: user.email, customerAccountName: user.name })
    .from(order)
    .innerJoin(user, eq(user.id, order.userId))
    .where(eq(order.id, id));
  if (!found) return null;

  const actor = alias(user, 'actor');
  const [items, history, shipments, payments, refunds, returns] = await Promise.all([
    db.select().from(orderItem).where(eq(orderItem.orderId, id)),
    db
      .select({
        createdAt: orderStatusHistory.createdAt,
        fromStatus: orderStatusHistory.fromStatus,
        toStatus: orderStatusHistory.toStatus,
        source: orderStatusHistory.source,
        note: orderStatusHistory.note,
        actorName: actor.name,
      })
      .from(orderStatusHistory)
      .leftJoin(actor, eq(actor.id, orderStatusHistory.actorUserId))
      .where(eq(orderStatusHistory.orderId, id)),
    db.select().from(shipment).where(eq(shipment.orderId, id)).orderBy(desc(shipment.createdAt)),
    db.select().from(payment).where(eq(payment.orderId, id)),
    db.select().from(refund).where(eq(refund.orderId, id)),
    db.select().from(returnRequest).where(eq(returnRequest.orderId, id)).orderBy(desc(returnRequest.createdAt)),
  ]);
  const events = shipments.length
    ? await db
        .select()
        .from(shipmentEvent)
        .where(
          inArray(
            shipmentEvent.shipmentId,
            shipments.map((row) => row.id),
          ),
        )
    : [];

  return {
    ...found.order,
    customerEmail: found.customerEmail,
    customerAccountName: found.customerAccountName,
    items,
    shipments,
    payments,
    refunds,
    returns,
    timeline: buildTimeline({
      history,
      shipmentEvents: events,
      payments: payments.map((row) => ({ ...row, method: row.method })),
      refunds,
    }),
  };
}

export type OrderDetail = NonNullable<Awaited<ReturnType<typeof getOrderDetail>>>;
