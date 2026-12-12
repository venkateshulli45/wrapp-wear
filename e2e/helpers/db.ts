import { randomUUID } from 'node:crypto';
import postgres from 'postgres';
import { e2eDatabaseUrl } from '../e2e-env';

/** Direct SQL against the e2e database (never your development database). */
export function sql() {
  return postgres(e2eDatabaseUrl(), { max: 1, onnotice: () => {} });
}

/** A confirmed COD order with one item, ready to be packed. Returns its id and number. */
export async function createConfirmedOrder(): Promise<{ id: string; orderNumber: string; customerId: string }> {
  const db = sql();
  try {
    const tag = randomUUID().slice(0, 8);
    const customerId = randomUUID();
    await db`INSERT INTO "user" (id, name, email, email_verified, role, phone_number)
             VALUES (${customerId}, 'E2E Customer', ${`e2e-customer-${tag}@example.com`}, true, 'customer', ${`+9170${tag.replace(/\D/g, '1').padEnd(8, '1').slice(0, 8)}`})`;
    const [product] = await db`INSERT INTO product (slug, name, mrp_paise, price_paise, status)
                               VALUES (${`e2e-${tag}`}, 'E2E Linen Shirt', 149900, 99900, 'active') RETURNING id`;
    const [variant] = await db`INSERT INTO product_variant (product_id, size, sku, stock_qty)
                               VALUES (${product.id}, 'M', ${`E2E-${tag}-M`}, 5) RETURNING id`;
    const orderNumber = `WW-E2E-${tag.toUpperCase()}`;
    const address = {
      fullName: 'E2E Customer',
      phone: '+917000000000',
      line1: '1 Beach Road',
      city: 'Visakhapatnam',
      district: 'Visakhapatnam',
      state: 'Andhra Pradesh',
      pincode: '530017',
    };
    const [order] = await db`INSERT INTO "order" (order_number, user_id, status, payment_method, payment_status,
                               subtotal_paise, total_paise, shipping_address, customer_name, customer_phone, district, zone)
                             VALUES (${orderNumber}, ${customerId}, 'confirmed', 'cod', 'cod_pending', 99900, 99900,
                               ${db.json(address)}, 'E2E Customer', '+917000000000', 'Visakhapatnam', 'A') RETURNING id`;
    await db`INSERT INTO order_item (order_id, variant_id, product_name, size, sku, unit_price_paise, quantity, line_total_paise)
             VALUES (${order.id}, ${variant.id}, 'E2E Linen Shirt', 'M', ${`E2E-${tag}-M`}, 99900, 1, 99900)`;
    return { id: order.id, orderNumber, customerId };
  } finally {
    await db.end({ timeout: 5 });
  }
}
