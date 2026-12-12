import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { db } from '@/lib/db';
import { order, shipment } from '@/lib/db/schema';
import { createOrder, createUser, createVariant, uid } from '@/test/fixtures';
import { addOrderNoteCore, bulkMarkPackedCore, changeOrderStatusCore } from './manage';
import { getOrderDetail, listOrders } from './queries';

async function setup(
  status: Parameters<typeof createOrder>[0]['status'],
  extra: Partial<Parameters<typeof createOrder>[0]> = {},
) {
  const customer = await createUser();
  const om = await createUser({ role: 'order_manager', name: 'Packing Priya' });
  const { variant } = await createVariant({ stockQty: 10 });
  const o = await createOrder({ userId: customer.id, variantId: variant.id, status, ...extra });
  return { o, ctx: { staff: { id: om.id, role: 'order_manager' as const, name: om.name }, actor: { userId: om.id } } };
}

const statusOf = async (id: string) =>
  (await db.select({ status: order.status }).from(order).where(eq(order.id, id)))[0].status;

describe('order actions (db)', () => {
  it('needs an AWB to ship with Delhivery, then records the shipment', async () => {
    const { o, ctx } = await setup('packed');
    await expect(
      changeOrderStatusCore(ctx, { orderId: o.id, to: 'shipped', expectedFrom: 'packed', carrier: 'delhivery' }),
    ).rejects.toThrow('Enter the AWB number from the Delhivery label.');

    const awb = `1490${uid()}`.replace(/[^0-9a-z]/gi, '');
    await changeOrderStatusCore(ctx, {
      orderId: o.id,
      to: 'shipped',
      expectedFrom: 'packed',
      carrier: 'delhivery',
      awb,
    });
    expect(await statusOf(o.id)).toBe('shipped');
    const [row] = await db.select().from(shipment).where(eq(shipment.orderId, o.id));
    expect(row).toMatchObject({ awb, carrier: 'delhivery', direction: 'forward', status: 'Manifested' });
  });

  it('lets local deliveries ship without an AWB', async () => {
    const { o, ctx } = await setup('packed');
    await changeOrderStatusCore(ctx, { orderId: o.id, to: 'shipped', expectedFrom: 'packed', carrier: 'local' });
    const [row] = await db.select().from(shipment).where(eq(shipment.orderId, o.id));
    expect(row).toMatchObject({ awb: null, carrier: 'local' });
  });

  it('refuses changes that only the courier or payment gateway should make', async () => {
    const { o, ctx } = await setup('shipped');
    await expect(
      changeOrderStatusCore(ctx, { orderId: o.id, to: 'delivered', expectedFrom: 'shipped' }),
    ).rejects.toThrow('This change comes from Delhivery or Cashfree, not from the admin.');
  });

  it('confirms unpaid orders by hand only for cash on delivery', async () => {
    const prepaid = await setup('pending_payment', { paymentMethod: 'prepaid' });
    await expect(
      changeOrderStatusCore(prepaid.ctx, { orderId: prepaid.o.id, to: 'confirmed', expectedFrom: 'pending_payment' }),
    ).rejects.toThrow('Online orders are confirmed when Cashfree reports the payment.');

    const cod = await setup('pending_payment', { paymentMethod: 'cod' });
    await changeOrderStatusCore(cod.ctx, { orderId: cod.o.id, to: 'confirmed', expectedFrom: 'pending_payment' });
    expect(await statusOf(cod.o.id)).toBe('confirmed');
  });

  it('needs a reason to cancel', async () => {
    const { o, ctx } = await setup('confirmed');
    await expect(
      changeOrderStatusCore(ctx, { orderId: o.id, to: 'cancelled', expectedFrom: 'confirmed', note: ' ' }),
    ).rejects.toThrow('Add a reason for cancelling.');
  });

  it('marks many orders packed and explains the ones it skipped', async () => {
    const a = await setup('confirmed');
    const b = await setup('confirmed');
    const c = await setup('packed');
    const result = await bulkMarkPackedCore(a.ctx, { orderIds: [a.o.id, b.o.id, c.o.id] });

    expect(result.packed).toBe(2);
    expect(result.skipped).toEqual([
      { orderNumber: c.o.orderNumber, reason: 'Order is no longer in status Confirmed' },
    ]);
  });

  it('appends notes with the author', async () => {
    const { o, ctx } = await setup('confirmed');
    await addOrderNoteCore(ctx, { orderId: o.id, note: 'Customer wants it gift wrapped' });
    await addOrderNoteCore(ctx, { orderId: o.id, note: 'Called, confirmed address' });
    const [row] = await db.select({ notes: order.internalNotes }).from(order).where(eq(order.id, o.id));
    const lines = row.notes.split('\n');
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatch(/Packing Priya: Customer wants it gift wrapped$/);
    expect(lines[1]).toMatch(/Packing Priya: Called, confirmed address$/);
  });
});

describe('order queries (db)', () => {
  it('finds orders by mobile digits, order number and AWB', async () => {
    const phone = `+9170${String(Date.now()).slice(-8)}`;
    const { o, ctx } = await setup('packed', { phone });
    const awb = `77${String(Date.now()).slice(-10)}`;
    await changeOrderStatusCore(ctx, {
      orderId: o.id,
      to: 'shipped',
      expectedFrom: 'packed',
      carrier: 'delhivery',
      awb,
    });

    const byPhone = await listOrders({ group: 'all', page: 1, q: phone.slice(3).replace(/(\d{5})/, '$1 ') });
    expect(byPhone.rows.map((row) => row.id)).toContain(o.id);
    const byNumber = await listOrders({ group: 'all', page: 1, q: o.orderNumber });
    expect(byNumber.rows.map((row) => row.id)).toEqual([o.id]);
    const byAwb = await listOrders({ group: 'shipped', page: 1, q: awb });
    expect(byAwb.rows.map((row) => row.id)).toEqual([o.id]);
    expect(byAwb.rows[0]).toMatchObject({ awb, itemsCount: 1 });
    expect(byAwb.groupCounts.shipped).toBeGreaterThanOrEqual(1);
  });

  it('loads the detail with a timeline', async () => {
    const { o, ctx } = await setup('confirmed');
    await changeOrderStatusCore(ctx, { orderId: o.id, to: 'packed', expectedFrom: 'confirmed', note: 'Ready' });
    const detail = await getOrderDetail(o.id);
    expect(detail?.items).toHaveLength(1);
    expect(detail?.timeline[0]).toMatchObject({
      kind: 'status',
      title: 'Packed',
      actorName: 'Packing Priya',
      detail: 'Ready',
    });
  });
});

describe('shipping with a duplicate AWB (db)', () => {
  it('never leaves an order shipped without its shipment', async () => {
    const a = await setup('packed');
    const b = await setup('packed');
    const awb = `55${String(Date.now()).slice(-10)}`;
    const results = await Promise.allSettled([
      changeOrderStatusCore(a.ctx, {
        orderId: a.o.id,
        to: 'shipped',
        expectedFrom: 'packed',
        carrier: 'delhivery',
        awb,
      }),
      changeOrderStatusCore(b.ctx, {
        orderId: b.o.id,
        to: 'shipped',
        expectedFrom: 'packed',
        carrier: 'delhivery',
        awb,
      }),
    ]);

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.find((r) => r.status === 'rejected') as PromiseRejectedResult;
    expect(rejected.reason.message).toMatch(/^That AWB is already on order /);
    for (const o of [a.o, b.o]) {
      const status = await statusOf(o.id);
      const shipments = await db.select().from(shipment).where(eq(shipment.orderId, o.id));
      expect(status === 'shipped' ? shipments.length : 0).toBe(shipments.length);
      expect(status === 'shipped').toBe(shipments.length === 1);
    }
  });
});
