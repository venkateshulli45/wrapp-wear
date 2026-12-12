import { and, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { saveAddressCore } from '@/lib/addresses/core';
import { addToCartCore, getCart } from '@/lib/cart/core';
import { db } from '@/lib/db';
import {
  appSetting,
  integration,
  order,
  orderItem,
  orderStatusHistory,
  product,
  productVariant,
} from '@/lib/db/schema';
import { clearIntegrationCache } from '@/lib/integrations/config';
import { createLiveProduct } from '@/test/catalog-fixtures';
import { createUser } from '@/test/fixtures';
import { placeOrderCore } from './place-order';

async function shopperWithAddress(pincode = '530017') {
  const shopper = await createUser({ name: 'Ravi Teja' });
  const { id } = await saveAddressCore(shopper.id, {
    fullName: 'Ravi Teja',
    phone: '9848011111',
    line1: '4-5-6 Station Road',
    city: 'Visakhapatnam',
    pincode,
  });
  return { shopper, addressId: id };
}

const stockOf = async (variantId: string) =>
  (await db.select({ stock: productVariant.stockQty }).from(productVariant).where(eq(productVariant.id, variantId)))[0]
    .stock;

describe('placeOrderCore (db)', () => {
  beforeEach(async () => {
    await db.delete(appSetting).where(eq(appSetting.key, 'store.cod'));
    await db.delete(integration).where(eq(integration.provider, 'cashfree'));
    clearIntegrationCache();
  });

  it('places a COD order from the cart: confirmed, stock reserved, cart emptied, history written', async () => {
    const { shopper, addressId } = await shopperWithAddress();
    const { variants } = await createLiveProduct({ M: 5 });
    await addToCartCore(shopper.id, { variantId: variants.M, quantity: 2 });

    const placed = await placeOrderCore(shopper.id, { addressId, paymentMethod: 'cod', source: { kind: 'cart' } });

    expect(placed.orderNumber).toMatch(/^WW-\d{4}-\d{6,}$/);
    const [row] = await db.select().from(order).where(eq(order.id, placed.orderId));
    expect(row).toMatchObject({
      status: 'confirmed',
      paymentMethod: 'cod',
      paymentStatus: 'cod_pending',
      subtotalPaise: 199800,
      totalPaise: 199800,
      district: 'Visakhapatnam',
      zone: 'A',
      customerPhone: '+919848011111',
    });
    expect(row.shippingAddress).toMatchObject({ pincode: '530017', line1: '4-5-6 Station Road' });
    expect(await stockOf(variants.M)).toBe(3);
    expect(await getCart(shopper.id)).toHaveLength(0);
    const items = await db.select().from(orderItem).where(eq(orderItem.orderId, placed.orderId));
    expect(items[0]).toMatchObject({ size: 'M', quantity: 2, unitPricePaise: 99900, lineTotalPaise: 199800 });
    const history = await db.select().from(orderStatusHistory).where(eq(orderStatusHistory.orderId, placed.orderId));
    expect(history).toEqual([
      expect.objectContaining({ fromStatus: null, toStatus: 'confirmed', source: 'customer', actorUserId: shopper.id }),
    ]);
  });

  it('lets only one of two shoppers buy the last unit', async () => {
    const a = await shopperWithAddress();
    const b = await shopperWithAddress();
    const { product: p, variants } = await createLiveProduct({ M: 1 });
    const buy = (who: typeof a) =>
      placeOrderCore(who.shopper.id, {
        addressId: who.addressId,
        paymentMethod: 'cod',
        source: { kind: 'buy_now', variantId: variants.M, quantity: 1 },
      });

    const results = await Promise.allSettled([buy(a), buy(b)]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.find((r) => r.status === 'rejected') as PromiseRejectedResult;
    expect(rejected.reason.message).toBe(`${p.name} (size M) is sold out.`);
    expect(await stockOf(variants.M)).toBe(0);
  });

  it('charges today’s price, not the price when it was added', async () => {
    const { shopper, addressId } = await shopperWithAddress();
    const { product: p, variants } = await createLiveProduct({ M: 5 });
    await addToCartCore(shopper.id, { variantId: variants.M, quantity: 1 });
    await db.update(product).set({ pricePaise: 89900 }).where(eq(product.id, p.id));

    const placed = await placeOrderCore(shopper.id, { addressId, paymentMethod: 'cod', source: { kind: 'cart' } });
    expect(placed.totalPaise).toBe(89900);
  });

  it('refuses lines that can no longer be bought and writes nothing', async () => {
    const { shopper, addressId } = await shopperWithAddress();
    const { product: p, variants } = await createLiveProduct({ M: 5, L: 2 });
    await addToCartCore(shopper.id, { variantId: variants.M, quantity: 1 });
    await addToCartCore(shopper.id, { variantId: variants.L, quantity: 2 });
    await db.update(productVariant).set({ stockQty: 1 }).where(eq(productVariant.id, variants.L));

    await expect(
      placeOrderCore(shopper.id, { addressId, paymentMethod: 'cod', source: { kind: 'cart' } }),
    ).rejects.toThrow(`Only 1 left of ${p.name} (size L).`);
    await db.update(product).set({ status: 'archived' }).where(eq(product.id, p.id));
    await expect(
      placeOrderCore(shopper.id, { addressId, paymentMethod: 'cod', source: { kind: 'cart' } }),
    ).rejects.toThrow(`${p.name} isn’t available any more.`);
    expect(await stockOf(variants.M)).toBe(5);
    expect(await db.select().from(order).where(eq(order.userId, shopper.id))).toHaveLength(0);
    expect(await getCart(shopper.id)).toHaveLength(2);
  });

  it('enforces the COD limit from Store settings', async () => {
    const { shopper, addressId } = await shopperWithAddress();
    await db
      .insert(appSetting)
      .values({ key: 'store.cod', value: { enabled: true, maxOrderPaise: 150000, extraFeePaise: 3500 } });
    const { variants } = await createLiveProduct({ M: 5 });
    await expect(
      placeOrderCore(shopper.id, {
        addressId,
        paymentMethod: 'cod',
        source: { kind: 'buy_now', variantId: variants.M, quantity: 2 },
      }),
    ).rejects.toThrow('Cash on delivery is available for orders up to ₹1,500.');

    const placed = await placeOrderCore(shopper.id, {
      addressId,
      paymentMethod: 'cod',
      source: { kind: 'buy_now', variantId: variants.M, quantity: 1 },
    });
    expect(placed.totalPaise).toBe(99900 + 3500);
  });

  it('won’t use someone else’s address or pay online while Cashfree is off', async () => {
    const owner = await shopperWithAddress();
    const thief = await shopperWithAddress();
    const { variants } = await createLiveProduct({ M: 5 });
    const buyNow = { kind: 'buy_now' as const, variantId: variants.M, quantity: 1 };

    await expect(
      placeOrderCore(thief.shopper.id, { addressId: owner.addressId, paymentMethod: 'cod', source: buyNow }),
    ).rejects.toThrow('That address isn’t yours.');
    await expect(
      placeOrderCore(owner.shopper.id, { addressId: owner.addressId, paymentMethod: 'prepaid', source: buyNow }),
    ).rejects.toThrow('Online payment isn’t available right now.');
    expect(await stockOf(variants.M)).toBe(5);
  });

  it('starts online orders as awaiting payment', async () => {
    const { shopper, addressId } = await shopperWithAddress();
    const { variants } = await createLiveProduct({ M: 5 });
    const placed = await placeOrderCore(shopper.id, {
      addressId,
      paymentMethod: 'prepaid',
      source: { kind: 'buy_now', variantId: variants.M, quantity: 1 },
      onlinePaymentAvailable: true,
    });
    const [row] = await db
      .select()
      .from(order)
      .where(and(eq(order.id, placed.orderId)));
    expect(row).toMatchObject({ status: 'pending_payment', paymentStatus: 'pending', paymentMethod: 'prepaid' });
    expect(await stockOf(variants.M)).toBe(4);
  });

  it('refuses an empty cart', async () => {
    const { shopper, addressId } = await shopperWithAddress();
    await expect(
      placeOrderCore(shopper.id, { addressId, paymentMethod: 'cod', source: { kind: 'cart' } }),
    ).rejects.toThrow('Your cart is empty.');
  });
});
