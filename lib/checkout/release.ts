import 'server-only';
import { and, eq, lt } from 'drizzle-orm';
import { db } from '@/lib/db';
import { order } from '@/lib/db/schema';
import { OrderTransitionError, transitionOrder } from '@/lib/orders/transition';

export const UNPAID_TIMEOUT_MINUTES = 30;

/** Cancels online orders still unpaid after 30 minutes, which puts their stock back. */
export async function releaseUnpaidOrdersCore(now = new Date()): Promise<{ cancelled: number }> {
  const cutoff = new Date(now.getTime() - UNPAID_TIMEOUT_MINUTES * 60_000);
  const stale = await db
    .select({ id: order.id })
    .from(order)
    .where(and(eq(order.status, 'pending_payment'), lt(order.placedAt, cutoff)))
    .limit(200);
  let cancelled = 0;
  for (const row of stale) {
    try {
      await transitionOrder({
        orderId: row.id,
        to: 'cancelled',
        expectedFrom: 'pending_payment',
        source: 'system',
        actor: { userId: null },
        note: 'Not paid within 30 minutes',
      });
      cancelled++;
    } catch (error) {
      if (!(error instanceof OrderTransitionError)) throw error;
    }
  }
  return { cancelled };
}
