import 'server-only';
import { and, count, desc, eq, gte, notInArray, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { order, returnRequest } from '@/lib/db/schema';

/** Midnight today in India (Asia/Kolkata, UTC+5:30, no daylight saving). */
export function startOfTodayIST(now = new Date()): Date {
  const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(now);
  return new Date(`${ymd}T00:00:00+05:30`);
}

const NOT_REVENUE = ['cancelled', 'payment_failed', 'pending_payment'] as const;

export async function getOverviewStats() {
  const today = startOfTodayIST();
  const [[todayRow], byStatus, [{ openReturns }], [cod]] = await Promise.all([
    db
      .select({
        orders: count(),
        revenue:
          sql<number>`coalesce(sum(${order.totalPaise}) filter (where ${notInArray(order.status, [...NOT_REVENUE])}), 0)`.mapWith(
            Number,
          ),
      })
      .from(order)
      .where(gte(order.placedAt, today)),
    db.select({ status: order.status, value: count() }).from(order).groupBy(order.status),
    db
      .select({ openReturns: count() })
      .from(returnRequest)
      .where(notInArray(returnRequest.status, ['rejected', 'refunded'])),
    db
      .select({ count: count(), paise: sql<number>`coalesce(sum(${order.totalPaise}), 0)`.mapWith(Number) })
      .from(order)
      .where(
        and(eq(order.paymentMethod, 'cod'), eq(order.status, 'delivered'), eq(order.paymentStatus, 'cod_pending')),
      ),
  ]);
  const of = (...statuses: string[]) =>
    byStatus.filter((row) => statuses.includes(row.status)).reduce((sum, row) => sum + row.value, 0);

  return {
    ordersToday: todayRow?.orders ?? 0,
    revenueTodayPaise: todayRow?.revenue ?? 0,
    toPack: of('confirmed'),
    inTransit: of('shipped', 'in_transit', 'out_for_delivery'),
    rto: of('rto_initiated'),
    returnsPending: openReturns,
    codAwaiting: { count: cod?.count ?? 0, paise: cod?.paise ?? 0 },
  };
}

export async function latestOrders(limit = 10) {
  return db
    .select({
      id: order.id,
      orderNumber: order.orderNumber,
      customerName: order.customerName,
      district: order.district,
      totalPaise: order.totalPaise,
      paymentMethod: order.paymentMethod,
      status: order.status,
      placedAt: order.placedAt,
    })
    .from(order)
    .where(notInArray(order.status, ['pending_payment']))
    .orderBy(desc(order.placedAt))
    .limit(limit);
}
