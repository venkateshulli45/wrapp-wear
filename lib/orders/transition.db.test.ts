import { and, eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { db } from '@/lib/db';
import { auditLog, order, orderStatusHistory, productVariant } from '@/lib/db/schema';
import { createOrder, createUser, createVariant } from '@/test/fixtures';
import { OrderTransitionError, transitionOrder } from './transition';

async function setup(status: Parameters<typeof createOrder>[0]['status'] = 'confirmed') {
  const customer = await createUser();
  const staff = await createUser({ role: 'order_manager' });
  const { variant } = await createVariant({ stockQty: 5 });
  const o = await createOrder({ userId: customer.id, variantId: variant.id, quantity: 2, status });
  return { o, staff, variant };
}

const historyFor = (orderId: string) =>
  db.select().from(orderStatusHistory).where(eq(orderStatusHistory.orderId, orderId));

describe('transitionOrder (db)', () => {
  it('moves confirmed → packed with one history row and an audit row', async () => {
    const { o, staff } = await setup();
    const result = await transitionOrder({
      orderId: o.id,
      to: 'packed',
      source: 'admin',
      actor: { userId: staff.id },
      note: 'Packed in poly mailer',
    });

    expect(result).toEqual({ from: 'confirmed', to: 'packed' });
    const [row] = await db.select().from(order).where(eq(order.id, o.id));
    expect(row.status).toBe('packed');
    const history = await historyFor(o.id);
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({
      fromStatus: 'confirmed',
      toStatus: 'packed',
      source: 'admin',
      actorUserId: staff.id,
      note: 'Packed in poly mailer',
    });
    const audits = await db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.entityId, o.id), eq(auditLog.action, 'order.status_changed')));
    expect(audits).toHaveLength(1);
  });

  it('lets only one of two simultaneous identical clicks win', async () => {
    const { o, staff } = await setup();
    const click = () =>
      transitionOrder({
        orderId: o.id,
        to: 'packed',
        expectedFrom: 'confirmed',
        source: 'admin',
        actor: { userId: staff.id },
      });
    const results = await Promise.allSettled([click(), click()]);

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.find((r) => r.status === 'rejected') as PromiseRejectedResult;
    expect(rejected.reason).toBeInstanceOf(OrderTransitionError);
    expect(rejected.reason.code).toBe('stale');
    expect(rejected.reason.message).toBe('Order is no longer in status Confirmed');
    expect(await historyFor(o.id)).toHaveLength(1);
  });

  it('rejects transitions the state machine does not allow', async () => {
    const { o, staff } = await setup('packed');
    await expect(
      transitionOrder({ orderId: o.id, to: 'delivered', source: 'admin', actor: { userId: staff.id } }),
    ).rejects.toMatchObject({ code: 'invalid_transition' });
    expect(await historyFor(o.id)).toHaveLength(0);
  });

  it('reports unknown orders', async () => {
    await expect(
      transitionOrder({
        orderId: '00000000-0000-0000-0000-000000000000',
        to: 'packed',
        source: 'system',
        actor: { userId: null },
      }),
    ).rejects.toMatchObject({ code: 'not_found' });
  });

  it('cancelling a confirmed order sets cancelled_at, keeps the reason and restocks', async () => {
    const { o, staff, variant } = await setup();
    await transitionOrder({
      orderId: o.id,
      to: 'cancelled',
      source: 'admin',
      actor: { userId: staff.id },
      note: 'Customer asked to cancel',
    });

    const [row] = await db.select().from(order).where(eq(order.id, o.id));
    expect(row.cancelledAt).toBeInstanceOf(Date);
    expect(row.cancelReason).toBe('Customer asked to cancel');
    const [v] = await db.select().from(productVariant).where(eq(productVariant.id, variant.id));
    expect(v.stockQty).toBe(7);
  });

  it('sets delivered_at and writes no audit row for carrier events', async () => {
    const { o } = await setup('out_for_delivery');
    await transitionOrder({ orderId: o.id, to: 'delivered', source: 'delhivery', actor: { userId: null } });

    const [row] = await db.select().from(order).where(eq(order.id, o.id));
    expect(row.deliveredAt).toBeInstanceOf(Date);
    const audits = await db.select().from(auditLog).where(eq(auditLog.entityId, o.id));
    expect(audits).toHaveLength(0);
  });
});
