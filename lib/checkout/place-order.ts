import 'server-only';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { NOT_YOURS_MESSAGE } from '@/lib/addresses/core';
import { clearCartCore } from '@/lib/cart/core';
import { db } from '@/lib/db';
import { address, cartItem, order, orderItem, orderStatusHistory, product, productVariant } from '@/lib/db/schema';
import { lookupPincode, UNSERVICEABLE_PIN_MESSAGE } from '@/lib/delivery/areas';
import { getIntegrationCredentials } from '@/lib/integrations/config';
import { formatOrderNumber } from '@/lib/orders/number';
import type { OrderStatus } from '@/lib/orders/state';
import { computeTotals } from '@/lib/pricing';
import { getSetting } from '@/lib/settings';
import { GuardError } from '@/lib/users/guards';

export type OrderSource = { kind: 'cart' } | { kind: 'buy_now'; variantId: string; quantity: number };

export type PlaceOrderInput = {
  addressId: string;
  paymentMethod: 'cod' | 'prepaid';
  source: OrderSource;
  /** Test seam: whether Cashfree is usable. Defaults to "are Cashfree keys saved and switched on". */
  onlinePaymentAvailable?: boolean;
};

export const ONLINE_UNAVAILABLE_MESSAGE = 'Online payment isn’t available right now.';

/** Year in India, for order numbers placed just after midnight IST. */
const indiaYear = () =>
  Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric' }).format(new Date()));

/**
 * Turns a cart (or a "Buy now") into an order in one transaction: today's prices, stock
 * locked and reserved, Store-setting rules for COD and online payment, and a snapshot of
 * the items and address. COD orders are confirmed at once; online orders wait for payment.
 */
export async function placeOrderCore(
  userId: string,
  input: PlaceOrderInput,
): Promise<{ orderId: string; orderNumber: string; status: OrderStatus; totalPaise: number }> {
  const [cod, prepaidDiscount] = await Promise.all([getSetting('store.cod'), getSetting('store.prepaid_discount')]);
  if (input.paymentMethod === 'prepaid') {
    const available = input.onlinePaymentAvailable ?? Boolean(await getIntegrationCredentials('cashfree'));
    if (!available) throw new GuardError(ONLINE_UNAVAILABLE_MESSAGE);
  }

  return db.transaction(async (tx) => {
    const [shipTo] = await tx
      .select()
      .from(address)
      .where(and(eq(address.id, input.addressId), eq(address.userId, userId)));
    if (!shipTo) throw new GuardError(NOT_YOURS_MESSAGE);
    const area = lookupPincode(shipTo.pincode);
    if (!area) throw new GuardError(UNSERVICEABLE_PIN_MESSAGE);

    const wanted =
      input.source.kind === 'cart'
        ? await tx
            .select({ variantId: cartItem.variantId, quantity: cartItem.quantity })
            .from(cartItem)
            .where(eq(cartItem.userId, userId))
        : [
            {
              variantId: input.source.variantId,
              quantity: Math.max(1, Math.min(10, Math.floor(input.source.quantity))),
            },
          ];
    if (wanted.length === 0) throw new GuardError('Your cart is empty.');

    // Lock the sizes being bought so two shoppers can't both take the last one.
    const rows = await tx
      .select({
        variantId: productVariant.id,
        size: productVariant.size,
        sku: productVariant.sku,
        stockQty: productVariant.stockQty,
        variantActive: productVariant.isActive,
        priceOverridePaise: productVariant.priceOverridePaise,
        productName: product.name,
        status: product.status,
        pricePaise: product.pricePaise,
        imageUrl: sql<
          string | null
        >`(SELECT i.url FROM "product_image" i WHERE i.product_id = "product"."id" ORDER BY i.sort_order LIMIT 1)`,
      })
      .from(productVariant)
      .innerJoin(product, eq(product.id, productVariant.productId))
      .where(
        inArray(
          productVariant.id,
          wanted.map((item) => item.variantId),
        ),
      )
      .orderBy(productVariant.id)
      .for('update', { of: productVariant });
    const byId = new Map(rows.map((row) => [row.variantId, row]));

    const lines = wanted.map((item) => {
      const row = byId.get(item.variantId);
      if (!row) throw new GuardError('Something in your cart isn’t available any more.');
      if (row.status !== 'active' || !row.variantActive)
        throw new GuardError(`${row.productName} isn’t available any more.`);
      if (row.stockQty <= 0) throw new GuardError(`${row.productName} (size ${row.size}) is sold out.`);
      if (item.quantity > row.stockQty)
        throw new GuardError(`Only ${row.stockQty} left of ${row.productName} (size ${row.size}).`);
      return { ...row, quantity: item.quantity, unitPricePaise: row.priceOverridePaise ?? row.pricePaise };
    });

    const totals = computeTotals({ lines, paymentMethod: input.paymentMethod, cod, prepaidDiscount });
    if (input.paymentMethod === 'cod' && !totals.codAllowed) throw new GuardError(totals.codBlockedReason as string);

    for (const line of lines) {
      const reserved = await tx
        .update(productVariant)
        .set({ stockQty: sql`${productVariant.stockQty} - ${line.quantity}`, updatedAt: new Date() })
        .where(and(eq(productVariant.id, line.variantId), sql`${productVariant.stockQty} >= ${line.quantity}`))
        .returning({ id: productVariant.id });
      if (reserved.length === 0) throw new GuardError(`${line.productName} (size ${line.size}) is sold out.`);
    }

    const [{ seq }] = await tx.execute<{ seq: string }>(sql`SELECT nextval('order_number_seq') AS seq`);
    const status: OrderStatus = input.paymentMethod === 'cod' ? 'confirmed' : 'pending_payment';
    const [created] = await tx
      .insert(order)
      .values({
        orderNumber: formatOrderNumber(indiaYear(), Number(seq)),
        userId,
        status,
        paymentMethod: input.paymentMethod,
        paymentStatus: input.paymentMethod === 'cod' ? 'cod_pending' : 'pending',
        subtotalPaise: totals.subtotalPaise,
        discountPaise: totals.discountPaise,
        shippingPaise: totals.shippingPaise,
        codFeePaise: totals.codFeePaise,
        totalPaise: totals.totalPaise,
        shippingAddress: {
          fullName: shipTo.fullName,
          phone: shipTo.phone,
          line1: shipTo.line1,
          line2: shipTo.line2,
          landmark: shipTo.landmark,
          city: shipTo.city,
          district: area.district,
          state: shipTo.state,
          pincode: shipTo.pincode,
        },
        customerName: shipTo.fullName,
        customerPhone: shipTo.phone,
        district: area.district,
        zone: area.zone,
      })
      .returning({ id: order.id, orderNumber: order.orderNumber });

    await tx.insert(orderItem).values(
      lines.map((line) => ({
        orderId: created.id,
        variantId: line.variantId,
        productName: line.productName,
        size: line.size,
        sku: line.sku,
        imageUrl: line.imageUrl,
        unitPricePaise: line.unitPricePaise,
        quantity: line.quantity,
        lineTotalPaise: line.unitPricePaise * line.quantity,
      })),
    );
    await tx.insert(orderStatusHistory).values({
      orderId: created.id,
      fromStatus: null,
      toStatus: status,
      source: 'customer',
      actorUserId: userId,
      note: input.paymentMethod === 'cod' ? 'Cash on delivery' : 'Waiting for online payment',
    });
    if (input.source.kind === 'cart') await clearCartCore(tx, userId);

    return { orderId: created.id, orderNumber: created.orderNumber, status, totalPaise: totals.totalPaise };
  });
}
