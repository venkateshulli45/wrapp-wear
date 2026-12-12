import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { db } from '@/lib/db';
import { order, productVariant } from '@/lib/db/schema';
import { createLiveProduct } from '@/test/catalog-fixtures';
import { createOrder, createUser } from '@/test/fixtures';
import { cancelOwnOrderCore, getCustomerOrder, listCustomerOrders, trackOrder } from './orders';

async function placed(status: Parameters<typeof createOrder>[0]['status'] = 'confirmed') {
  const shopper = await createUser();
  const { variants } = await createLiveProduct({ M: 2 });
  const phone = `+9197${String(Date.now()).slice(-8)}`;
  const o = await createOrder({ userId: shopper.id, variantId: variants.M, status, phone });
  return { shopper, o, variantId: variants.M, phone };
}

describe('customer orders (db)', () => {
  it('shows shoppers only their own orders', async () => {
    const { shopper, o } = await placed();
    const stranger = await createUser();
    expect((await listCustomerOrders(shopper.id)).map((row) => row.orderNumber)).toEqual([o.orderNumber]);
    expect((await getCustomerOrder(shopper.id, o.orderNumber))?.items).toHaveLength(1);
    expect(await getCustomerOrder(stranger.id, o.orderNumber)).toBeNull();
  });

  it('lets shoppers cancel before packing and puts the stock back', async () => {
    const { shopper, o, variantId } = await placed('confirmed');
    await cancelOwnOrderCore(shopper.id, { orderNumber: o.orderNumber, reason: 'Ordered the wrong size' });
    const [row] = await db.select().from(order).where(eq(order.id, o.id));
    expect(row).toMatchObject({ status: 'cancelled', cancelReason: 'Ordered the wrong size' });
    const [variant] = await db.select().from(productVariant).where(eq(productVariant.id, variantId));
    expect(variant.stockQty).toBe(3);
  });

  it('refuses to cancel packed orders or other people’s orders', async () => {
    const packed = await placed('packed');
    await expect(
      cancelOwnOrderCore(packed.shopper.id, { orderNumber: packed.o.orderNumber, reason: '' }),
    ).rejects.toThrow('This order is already packed, so it can’t be cancelled here. Contact us.');
    const mine = await placed('confirmed');
    const stranger = await createUser();
    await expect(cancelOwnOrderCore(stranger.id, { orderNumber: mine.o.orderNumber, reason: '' })).rejects.toThrow(
      'We couldn’t find that order.',
    );
    const [row] = await db.select().from(order).where(eq(order.id, mine.o.id));
    expect(row.status).toBe('confirmed');
  });

  it('tracks an order by number and mobile, without signing in', async () => {
    const { o, phone } = await placed('in_transit');
    const digits = phone.slice(3);
    expect((await trackOrder(o.orderNumber, `${digits.slice(0, 5)} ${digits.slice(5)}`))?.status).toBe('in_transit');
    expect(await trackOrder(o.orderNumber, '9000000000')).toBeNull();
    expect(await trackOrder('WW-0000-000000', digits)).toBeNull();
  });

  it('shows only progress on public Track Order, never the name, address or items', async () => {
    const { o, phone } = await placed('in_transit');
    const tracked = await trackOrder(o.orderNumber, phone);
    expect(tracked).toEqual({
      orderNumber: o.orderNumber,
      status: 'in_transit',
      placedAt: expect.any(Date),
      cancelReason: null,
      district: expect.any(String),
      itemCount: 1,
      history: expect.any(Array),
      shipment: null,
    });
  });
});
