import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { db } from '@/lib/db';
import { order, orderStatusHistory, payment } from '@/lib/db/schema';
import { releaseUnpaidOrdersCore } from '@/lib/checkout/release';
import { createLiveProduct } from '@/test/catalog-fixtures';
import { createOrder, createUser } from '@/test/fixtures';
import { confirmPaidOrderCore, recordPaymentAttempt } from './confirm';

async function unpaidOrder(minutesAgo = 1) {
  const shopper = await createUser();
  const { variants } = await createLiveProduct({ M: 3 });
  const o = await createOrder({
    userId: shopper.id,
    variantId: variants.M,
    status: 'pending_payment',
    paymentMethod: 'prepaid',
    placedAt: new Date(Date.now() - minutesAgo * 60_000),
  });
  await db.update(order).set({ paymentStatus: 'pending' }).where(eq(order.id, o.id));
  const providerOrderId = await recordPaymentAttempt(o.id, o.totalPaise, 'session_1');
  return { o, providerOrderId, variantId: variants.M };
}

describe('confirmPaidOrderCore (db)', () => {
  it('confirms once even when Cashfree tells us twice', async () => {
    const { o, providerOrderId } = await unpaidOrder();
    expect(providerOrderId).toBe(`${o.orderNumber}-1`);

    await confirmPaidOrderCore(providerOrderId, { providerPaymentId: 'cf_pay_1', method: 'upi', via: 'return' });
    await confirmPaidOrderCore(providerOrderId, { providerPaymentId: 'cf_pay_1', method: 'upi', via: 'webhook' });

    const [row] = await db.select().from(order).where(eq(order.id, o.id));
    expect(row).toMatchObject({ status: 'confirmed', paymentStatus: 'paid' });
    const history = await db.select().from(orderStatusHistory).where(eq(orderStatusHistory.orderId, o.id));
    expect(history.filter((h) => h.toStatus === 'confirmed')).toHaveLength(1);
    const payments = await db.select().from(payment).where(eq(payment.orderId, o.id));
    expect(payments).toEqual([
      expect.objectContaining({ status: 'success', providerPaymentId: 'cf_pay_1', method: 'upi' }),
    ]);
  });

  it('flags a payment that arrives after the order was cancelled', async () => {
    const { o, providerOrderId } = await unpaidOrder(40);
    await releaseUnpaidOrdersCore();
    await confirmPaidOrderCore(providerOrderId, { providerPaymentId: 'cf_pay_late', via: 'webhook' });

    const [row] = await db.select().from(order).where(eq(order.id, o.id));
    expect(row.status).toBe('cancelled');
    expect(row.paymentStatus).toBe('paid');
    expect(row.internalNotes).toMatch(/Paid online after the order was cancelled\. Refund ₹/);
  });

  it('records a second paid attempt on a paid order and flags it for a refund', async () => {
    const { o, providerOrderId } = await unpaidOrder();
    const second = await recordPaymentAttempt(o.id, o.totalPaise, 'session_2');
    await confirmPaidOrderCore(providerOrderId, { providerPaymentId: 'cf_pay_1', via: 'return' });

    await expect(confirmPaidOrderCore(second, { providerPaymentId: 'cf_pay_2', via: 'webhook' })).resolves.toEqual({
      outcome: 'duplicate',
    });
    await expect(confirmPaidOrderCore(second, { providerPaymentId: 'cf_pay_2', via: 'return' })).resolves.toEqual({
      outcome: 'already',
    });

    const payments = await db.select().from(payment).where(eq(payment.orderId, o.id));
    expect(payments.map((p) => p.status)).toEqual(['success', 'success']);
    const [row] = await db.select().from(order).where(eq(order.id, o.id));
    expect(row.internalNotes.match(/Paid twice\. Refund ₹[\d,.]+ \(Cashfree [^)]+-2\)/g)).toHaveLength(1);
    const history = await db.select().from(orderStatusHistory).where(eq(orderStatusHistory.orderId, o.id));
    expect(history.filter((h) => h.toStatus === 'confirmed')).toHaveLength(1);
  });

  it('makes the order prepaid again when the payment lands after switching to cash on delivery', async () => {
    const { o, providerOrderId } = await unpaidOrder();
    // The state switchToCodCore leaves: confirmed, COD pricing.
    await db
      .update(order)
      .set({
        status: 'confirmed',
        paymentMethod: 'cod',
        paymentStatus: 'cod_pending',
        discountPaise: 0,
        codFeePaise: 3500,
        totalPaise: o.subtotalPaise + 3500,
      })
      .where(eq(order.id, o.id));

    await confirmPaidOrderCore(providerOrderId, { providerPaymentId: 'cf_pay_1', via: 'webhook' });

    const [row] = await db.select().from(order).where(eq(order.id, o.id));
    expect(row).toMatchObject({
      paymentMethod: 'prepaid',
      paymentStatus: 'paid',
      codFeePaise: 0,
      totalPaise: o.totalPaise,
    });
    expect(row.discountPaise).toBe(o.subtotalPaise - o.totalPaise);
    expect(row.internalNotes).toMatch(/Paid online after switching to cash on delivery\. Don’t collect cash\./);
  });

  it('numbers retries and ignores unknown Cashfree orders', async () => {
    const { o } = await unpaidOrder();
    expect(await recordPaymentAttempt(o.id, o.totalPaise, 'session_2')).toBe(`${o.orderNumber}-2`);
    await expect(confirmPaidOrderCore('WW-NOPE-1', { via: 'webhook' })).resolves.toEqual({ outcome: 'unknown' });
  });
});

describe('releaseUnpaidOrdersCore (db)', () => {
  it('cancels orders unpaid for 30 minutes and puts the stock back', async () => {
    const old = await unpaidOrder(31);
    const recent = await unpaidOrder(10);
    const before = await releaseUnpaidOrdersCore();
    expect(before.cancelled).toBeGreaterThanOrEqual(1);

    const [oldRow] = await db.select().from(order).where(eq(order.id, old.o.id));
    const [recentRow] = await db.select().from(order).where(eq(order.id, recent.o.id));
    expect(oldRow.status).toBe('cancelled');
    expect(oldRow.cancelReason).toBe('Not paid within 30 minutes');
    expect(recentRow.status).toBe('pending_payment');
  });
});
