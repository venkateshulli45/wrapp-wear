import { randomUUID } from 'node:crypto';
import { db } from '@/lib/db';
import { order, orderItem, type OrderStatus, type PaymentMethod, product, productVariant, user } from '@/lib/db/schema';
import type { Role } from '@/lib/permissions';

/** Small builders for DB tests. Every row gets unique values so tests don't collide. */

export const uid = () => randomUUID().slice(0, 8);

export async function createUser(input: { role?: Role; banned?: boolean; name?: string } = {}) {
  const id = randomUUID();
  const [row] = await db
    .insert(user)
    .values({
      id,
      name: input.name ?? `Test ${uid()}`,
      email: `test-${id}@example.com`,
      emailVerified: true,
      role: input.role ?? 'customer',
      banned: input.banned ?? false,
    })
    .returning();
  return row;
}

export async function createVariant(input: { stockQty?: number; pricePaise?: number } = {}) {
  const code = uid();
  const [p] = await db
    .insert(product)
    .values({
      slug: `test-${code}`,
      name: `Test Shirt ${code}`,
      mrpPaise: 149900,
      pricePaise: input.pricePaise ?? 99900,
      status: 'active',
    })
    .returning();
  const [v] = await db
    .insert(productVariant)
    .values({ productId: p.id, size: 'M', sku: `TEST-${code}-M`, stockQty: input.stockQty ?? 5 })
    .returning();
  return { product: p, variant: v };
}

export async function createOrder(input: {
  userId: string;
  variantId: string;
  quantity?: number;
  status?: OrderStatus;
  paymentMethod?: PaymentMethod;
  placedAt?: Date;
  phone?: string;
  district?: string;
}) {
  const quantity = input.quantity ?? 1;
  const unit = 99900;
  const [o] = await db
    .insert(order)
    .values({
      orderNumber: `WW-TEST-${uid()}`,
      userId: input.userId,
      status: input.status ?? 'confirmed',
      paymentMethod: input.paymentMethod ?? 'prepaid',
      paymentStatus: (input.paymentMethod ?? 'prepaid') === 'cod' ? 'cod_pending' : 'paid',
      subtotalPaise: unit * quantity,
      totalPaise: unit * quantity,
      shippingAddress: {
        fullName: 'Test Customer',
        phone: input.phone ?? '+919000000000',
        line1: '1-2-3 Beach Road',
        city: 'Visakhapatnam',
        district: input.district ?? 'Visakhapatnam',
        state: 'Andhra Pradesh',
        pincode: '530001',
      },
      customerName: 'Test Customer',
      customerPhone: input.phone ?? '+919000000000',
      district: input.district ?? 'Visakhapatnam',
      zone: 'A',
      placedAt: input.placedAt ?? new Date(),
    })
    .returning();
  await db.insert(orderItem).values({
    orderId: o.id,
    variantId: input.variantId,
    productName: 'Test Shirt',
    size: 'M',
    sku: 'TEST-M',
    unitPricePaise: unit,
    quantity,
    lineTotalPaise: unit * quantity,
  });
  return o;
}
