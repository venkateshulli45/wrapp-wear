import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/lib/db';
import { appSetting, order } from '@/lib/db/schema';
import { createLiveProduct } from '@/test/catalog-fixtures';
import { createOrder, createUser } from '@/test/fixtures';
import { switchToCodCore } from './switch-to-cod';

async function unpaid(owner?: { id: string }) {
  const shopper = owner ?? (await createUser());
  const { variants } = await createLiveProduct({ M: 3 });
  const o = await createOrder({
    userId: shopper.id,
    variantId: variants.M,
    status: 'pending_payment',
    paymentMethod: 'prepaid',
  });
  await db
    .update(order)
    .set({ paymentStatus: 'pending', discountPaise: 4900, totalPaise: 95000 })
    .where(eq(order.id, o.id));
  return { shopper, o };
}

describe('switchToCodCore (db)', () => {
  beforeEach(async () => {
    await db.delete(appSetting).where(eq(appSetting.key, 'store.cod'));
  });

  it('turns an unpaid online order into a confirmed COD order with COD pricing', async () => {
    await db
      .insert(appSetting)
      .values({ key: 'store.cod', value: { enabled: true, maxOrderPaise: 500000, extraFeePaise: 3500 } });
    const { shopper, o } = await unpaid();
    await switchToCodCore(shopper.id, o.orderNumber);
    const [row] = await db.select().from(order).where(eq(order.id, o.id));
    expect(row).toMatchObject({
      status: 'confirmed',
      paymentMethod: 'cod',
      paymentStatus: 'cod_pending',
      discountPaise: 0,
      codFeePaise: 3500,
      totalPaise: 99900 + 3500,
    });
  });

  it('respects the COD rules and only works on your own unpaid order', async () => {
    await db
      .insert(appSetting)
      .values({ key: 'store.cod', value: { enabled: false, maxOrderPaise: 500000, extraFeePaise: 0 } });
    const { shopper, o } = await unpaid();
    await expect(switchToCodCore(shopper.id, o.orderNumber)).rejects.toThrow(
      'Cash on delivery isn’t available right now.',
    );
    const stranger = await createUser();
    await expect(switchToCodCore(stranger.id, o.orderNumber)).rejects.toThrow('We couldn’t find that order.');
  });
});
