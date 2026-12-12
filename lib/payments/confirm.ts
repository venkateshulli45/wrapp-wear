import 'server-only';
import { and, count, desc, eq, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { order, payment } from '@/lib/db/schema';
import { getEnv } from '@/lib/env';
import { formatINR } from '@/lib/format';
import { getIntegrationCredentials } from '@/lib/integrations/config';
import { OrderTransitionError, transitionOrder } from '@/lib/orders/transition';
import { GuardError } from '@/lib/users/guards';
import { createCashfreeOrder, paymentExpiry } from './cashfree-pg';

/**
 * Each attempt to pay gets its own Cashfree order id, "<order number>-<attempt>", stored on
 * a payment row, so retries never clash and webhooks map back to our order.
 */
export async function recordPaymentAttempt(
  orderId: string,
  amountPaise: number,
  paymentSessionId: string,
): Promise<string> {
  return db.transaction(async (tx) => {
    const [owner] = await tx
      .select({ orderNumber: order.orderNumber })
      .from(order)
      .where(eq(order.id, orderId))
      .for('update');
    if (!owner) throw new GuardError('That order no longer exists.');
    const [{ attempts }] = await tx.select({ attempts: count() }).from(payment).where(eq(payment.orderId, orderId));
    const providerOrderId = `${owner.orderNumber}-${attempts + 1}`;
    await tx.insert(payment).values({
      orderId,
      provider: 'cashfree',
      providerOrderId,
      amountPaise,
      status: 'created',
      raw: { paymentSessionId },
    });
    return providerOrderId;
  });
}

/** Creates a Cashfree payment session for the shopper's unpaid online order. */
export async function startOnlinePaymentCore(
  customer: { id: string; name: string },
  orderNumber: string,
): Promise<{ paymentSessionId: string; mode: 'sandbox' | 'live' }> {
  const [found] = await db
    .select()
    .from(order)
    .where(and(eq(order.orderNumber, orderNumber), eq(order.userId, customer.id)));
  if (!found) throw new GuardError('We couldn’t find that order.');
  if (found.status !== 'pending_payment' || found.paymentMethod !== 'prepaid') {
    throw new GuardError('This order doesn’t need paying now.');
  }
  const creds = await getIntegrationCredentials('cashfree');
  if (!creds) throw new GuardError('Online payment isn’t available right now.');
  const base = getEnv().NEXT_PUBLIC_APP_URL || getEnv().BETTER_AUTH_URL;
  // Reserve the attempt number first so a retry never reuses a Cashfree order id.
  const providerOrderId = await recordPaymentAttempt(found.id, found.totalPaise, '');
  const { paymentSessionId } = await createCashfreeOrder(creds, {
    providerOrderId,
    amountPaise: found.totalPaise,
    customer: { id: customer.id, name: found.customerName, phone: found.customerPhone },
    returnUrl: `${base}/checkout/return?order=${encodeURIComponent(found.orderNumber)}`,
    notifyUrl: `${base}/api/webhooks/cashfree`,
    expiresAt: paymentExpiry(found.placedAt),
  });
  await db
    .update(payment)
    .set({ status: 'pending', raw: { paymentSessionId }, updatedAt: new Date() })
    .where(eq(payment.providerOrderId, providerOrderId));
  return { paymentSessionId, mode: creds.mode };
}

/** Latest Cashfree order id for one of our orders (for checking status on the return page). */
export async function latestProviderOrderId(orderId: string): Promise<string | null> {
  const [row] = await db
    .select({ providerOrderId: payment.providerOrderId })
    .from(payment)
    .where(eq(payment.orderId, orderId))
    .orderBy(desc(payment.createdAt))
    .limit(1);
  return row?.providerOrderId ?? null;
}

/**
 * Cashfree says this attempt was paid. Safe to call any number of times (return page and
 * webhook both call it): the order is confirmed once. A payment staff must act on is recorded
 * with a note on the order: paid after cancellation or paid twice (refund it), or paid after
 * switching to cash on delivery (the order becomes prepaid again, so no cash is collected).
 */
export async function confirmPaidOrderCore(
  providerOrderId: string,
  info: { providerPaymentId?: string; method?: string; via: 'return' | 'webhook' },
): Promise<{ outcome: 'confirmed' | 'already' | 'late' | 'duplicate' | 'unknown' }> {
  const [attempt] = await db
    .select({
      paymentId: payment.id,
      orderId: payment.orderId,
      status: order.status,
      paymentStatus: order.paymentStatus,
      amountPaise: payment.amountPaise,
    })
    .from(payment)
    .innerJoin(order, eq(order.id, payment.orderId))
    .where(eq(payment.providerOrderId, providerOrderId));
  if (!attempt) return { outcome: 'unknown' };

  const markPaid = async (tx: Parameters<Parameters<typeof db.transaction>[0]>[0]) => {
    await tx
      .update(payment)
      .set({
        status: 'success',
        providerPaymentId: info.providerPaymentId ?? null,
        method: info.method ?? null,
        updatedAt: new Date(),
      })
      .where(eq(payment.id, attempt.paymentId));
    await tx.update(order).set({ paymentStatus: 'paid', updatedAt: new Date() }).where(eq(order.id, attempt.orderId));
  };

  if (attempt.status === 'pending_payment') {
    try {
      await transitionOrder({
        orderId: attempt.orderId,
        to: 'confirmed',
        expectedFrom: 'pending_payment',
        source: 'cashfree',
        actor: { userId: null },
        note: info.via === 'webhook' ? 'Payment received (Cashfree notification)' : 'Payment received',
        inTransaction: markPaid,
      });
      return { outcome: 'confirmed' };
    } catch (error) {
      if (!(error instanceof OrderTransitionError)) throw error;
      // Someone else confirmed or cancelled it in the meantime; fall through and re-read.
    }
  }

  // Not the attempt that confirmed the order: decide under the order's lock, once per attempt.
  return db.transaction(async (tx) => {
    const [now] = await tx
      .select({
        status: order.status,
        paymentStatus: order.paymentStatus,
        paymentMethod: order.paymentMethod,
        subtotalPaise: order.subtotalPaise,
      })
      .from(order)
      .where(eq(order.id, attempt.orderId))
      .for('update');
    const [row] = await tx.select({ status: payment.status }).from(payment).where(eq(payment.id, attempt.paymentId));
    if (!now || row?.status === 'success') return { outcome: 'already' as const };

    const paid = `${formatINR(attempt.amountPaise)} (Cashfree ${providerOrderId})`;
    const addNote = (note: string) =>
      tx
        .update(order)
        .set({
          internalNotes: sql`CASE WHEN ${order.internalNotes} = '' THEN ${note} ELSE ${order.internalNotes} || E'\n' || ${note} END`,
        })
        .where(eq(order.id, attempt.orderId));

    if (now.status === 'cancelled') {
      await markPaid(tx);
      await addNote(`Paid online after the order was cancelled. Refund ${paid}.`);
      return { outcome: 'late' as const };
    }
    if (now.paymentStatus === 'paid') {
      await markPaid(tx);
      await addNote(`Paid twice. Refund ${paid}.`);
      return { outcome: 'duplicate' as const };
    }
    await markPaid(tx);
    if (now.paymentMethod === 'cod') {
      // Switched to cash on delivery while this payment was still going through.
      await tx
        .update(order)
        .set({
          paymentMethod: 'prepaid',
          codFeePaise: 0,
          totalPaise: attempt.amountPaise,
          discountPaise: Math.max(0, now.subtotalPaise - attempt.amountPaise),
        })
        .where(eq(order.id, attempt.orderId));
      await addNote(`Paid online after switching to cash on delivery. Don’t collect cash. Paid ${paid}.`);
    }
    return { outcome: 'already' as const };
  });
}

export async function markPaymentFailed(
  providerOrderId: string,
  info: { providerPaymentId?: string; method?: string },
) {
  await db
    .update(payment)
    .set({
      status: 'failed',
      providerPaymentId: info.providerPaymentId ?? null,
      method: info.method ?? null,
      updatedAt: new Date(),
    })
    .where(and(eq(payment.providerOrderId, providerOrderId), sql`${payment.status} <> 'success'`));
}
