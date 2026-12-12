/**
 * Demo data for local development: `pnpm db:seed`.
 * Products, customers with addresses, staff for every role and ~30 orders spread
 * across every order status, with history, payments, shipments, returns and a refund.
 * Refuses to run in production; safe to run twice (it stops if seed data exists).
 */
import { config } from 'dotenv';

config({ path: '.env', quiet: true });
config({ path: '.env.local', override: true, quiet: true });

const STAFF_PASSWORD = 'Seed-Password-123!';
const CUSTOMER_PASSWORD = 'Seed-Customer-123!';
const SIZES = ['S', 'M', 'L', 'XL', 'XXL'];

const PLACES = [
  { district: 'Visakhapatnam', city: 'Visakhapatnam', pincode: '530017', zone: 'A' },
  { district: 'Visakhapatnam', city: 'Gajuwaka', pincode: '530026', zone: 'A' },
  { district: 'Vizianagaram', city: 'Vizianagaram', pincode: '535002', zone: 'B' },
  { district: 'Srikakulam', city: 'Srikakulam', pincode: '532001', zone: 'B' },
  { district: 'East Godavari', city: 'Kakinada', pincode: '533001', zone: 'B' },
  { district: 'East Godavari', city: 'Rajahmundry', pincode: '533101', zone: 'B' },
  { district: 'West Godavari', city: 'Eluru', pincode: '534001', zone: 'B' },
  { district: 'West Godavari', city: 'Bhimavaram', pincode: '534201', zone: 'B' },
] as const;

const CUSTOMERS = [
  'Lakshmi Prasanna',
  'Ravi Teja',
  'Sravani Reddy',
  'Kiran Kumar',
  'Divya Sri',
  'Manoj Varma',
  'Anusha Naidu',
  'Sai Charan',
];

const PRODUCTS = [
  { name: 'Coastal Linen Shirt', category: 'mens-shirts', mrp: 1999, price: 1499, fabric: '100% linen, 160 GSM' },
  { name: 'Indigo Oxford Shirt', category: 'mens-shirts', mrp: 1799, price: 1299, fabric: 'Cotton oxford weave' },
  { name: 'Beach Road Resort Shirt', category: 'mens-shirts', mrp: 1599, price: 999, fabric: 'Rayon, printed' },
  { name: 'Araku Block-Print Kurti', category: 'womens-kurtis', mrp: 1499, price: 1099, fabric: 'Cotton cambric' },
  {
    name: 'Godavari Chanderi Kurti',
    category: 'womens-kurtis',
    mrp: 2499,
    price: 1899,
    fabric: 'Chanderi silk-cotton',
  },
  { name: 'Rushikonda A-Line Kurti', category: 'womens-kurtis', mrp: 1299, price: 899, fabric: 'Viscose crepe' },
];

/** Deterministic pseudo-random numbers so every seed looks the same. */
function rng(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 2 ** 32;
    return state / 2 ** 32;
  };
}

async function main() {
  if (process.env.NODE_ENV === 'production') throw new Error('Refusing to seed a production database.');

  const { like, sql } = await import('drizzle-orm');
  const { db } = await import('@/lib/db');
  const s = await import('@/lib/db/schema');
  const { createCredentialUser } = await import('@/lib/users/credentials');
  const { ORDER_TRANSITIONS } = await import('@/lib/orders/state');
  const { formatOrderNumber } = await import('@/lib/orders/number');
  type OrderStatus = (typeof s.orderStatus.enumValues)[number];

  const existing = await db.select({ id: s.product.id }).from(s.product).where(like(s.product.slug, 'seed-%')).limit(1);
  if (existing.length > 0) {
    console.info('· Seed data already present. Nothing to do.');
    process.exit(0);
  }

  const random = rng(42);
  const pick = <T>(items: readonly T[]) => items[Math.floor(random() * items.length)];

  // Shortest path of statuses from pending_payment to each target (for realistic history).
  function pathTo(target: OrderStatus): OrderStatus[] {
    const queue: OrderStatus[][] = [['pending_payment']];
    while (queue.length > 0) {
      const path = queue.shift() as OrderStatus[];
      const last = path[path.length - 1];
      if (last === target) return path;
      for (const next of ORDER_TRANSITIONS[last]) if (!path.includes(next)) queue.push([...path, next]);
    }
    throw new Error(`No path to ${target}`);
  }

  await db.transaction(async (tx) => {
    // Staff, one per role.
    const staff: Record<string, string> = {};
    for (const role of ['super_admin', 'admin', 'order_manager', 'catalog_manager', 'support'] as const) {
      const created = await createCredentialUser(tx, {
        email: `${role.replace('_', '.')}@seed.wrrapwear.test`,
        name: `Seed ${role.replace('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase())}`,
        password: STAFF_PASSWORD,
        role,
      });
      staff[role] = created.id;
    }

    // Catalog.
    const [mens] = await tx.insert(s.category).values({ name: "Men's Shirts", slug: 'mens-shirts' }).returning();
    const [womens] = await tx
      .insert(s.category)
      .values({ name: "Women's Kurtis", slug: 'womens-kurtis', sortOrder: 1 })
      .returning();
    const [chart] = await tx
      .insert(s.sizeChart)
      .values({
        name: 'Regular fit (inches)',
        unit: 'in',
        columns: ['Size', 'Chest', 'Length', 'Shoulder'],
        rows: [
          { Size: 'S', Chest: '38', Length: '28', Shoulder: '17' },
          { Size: 'M', Chest: '40', Length: '29', Shoulder: '17.5' },
          { Size: 'L', Chest: '42', Length: '30', Shoulder: '18' },
          { Size: 'XL', Chest: '44', Length: '31', Shoulder: '18.5' },
          { Size: 'XXL', Chest: '46', Length: '32', Shoulder: '19' },
        ],
        howToMeasure: 'Measure around the fullest part of the chest, keeping the tape level.',
      })
      .returning();

    const variants: { id: string; sku: string; size: string; productName: string; price: number }[] = [];
    for (const [index, item] of PRODUCTS.entries()) {
      const slug = `seed-${item.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
      const [p] = await tx
        .insert(s.product)
        .values({
          slug,
          name: item.name,
          description: `${item.name} from the Wrrap Wear coastal collection.`,
          fabricDetails: item.fabric,
          washCare: 'Machine wash cold, inside out. Do not bleach. Dry in shade.',
          categoryId: item.category === 'mens-shirts' ? mens.id : womens.id,
          sizeChartId: chart.id,
          mrpPaise: item.mrp * 100,
          pricePaise: item.price * 100,
          status: 'active',
          isNewArrival: index % 2 === 0,
          isBestSeller: index % 3 === 0,
          hsnCode: item.category === 'mens-shirts' ? '6205' : '6204',
        })
        .returning();
      await tx
        .insert(s.productImage)
        .values({ productId: p.id, url: `/images/placeholder-${index + 1}.jpg`, alt: item.name });
      for (const size of SIZES) {
        const sku = `WW-${String(index + 1).padStart(3, '0')}-${size}`;
        const [v] = await tx
          .insert(s.productVariant)
          .values({ productId: p.id, size, sku, stockQty: 5 + Math.floor(random() * 20) })
          .returning();
        variants.push({ id: v.id, sku, size, productName: item.name, price: item.price * 100 });
      }
    }

    // Customers with two addresses each.
    const customers: { id: string; name: string; phone: string }[] = [];
    for (const [index, name] of CUSTOMERS.entries()) {
      const phone = `+9198${String(48000000 + index * 1111).padStart(8, '0')}`;
      const created = await createCredentialUser(tx, {
        email: `${name.toLowerCase().replace(/\s+/g, '.')}@seed.wrrapwear.test`,
        name,
        password: CUSTOMER_PASSWORD,
        role: 'customer',
        phoneNumber: phone,
      });
      for (const offset of [0, 1]) {
        const place = PLACES[(index + offset * 3) % PLACES.length];
        await tx.insert(s.address).values({
          userId: created.id,
          fullName: name,
          phone,
          line1: `${10 + index}-${offset + 1}-${20 + index}, Main Road`,
          city: place.city,
          district: place.district,
          pincode: place.pincode,
          isDefault: offset === 0,
        });
      }
      customers.push({ id: created.id, name, phone });
    }

    // Orders: every status at least twice, plus a few extra delivered ones.
    const targets = [
      ...s.orderStatus.enumValues,
      ...s.orderStatus.enumValues,
      'delivered',
      'delivered',
      'confirmed',
      'shipped',
      'in_transit',
      'out_for_delivery',
    ] as OrderStatus[];
    const now = Date.now();
    const scanSteps: Partial<Record<OrderStatus, string>> = {
      shipped: 'Picked up',
      in_transit: 'In transit',
      out_for_delivery: 'Out for delivery',
      delivered: 'Delivered',
      rto_initiated: 'RTO initiated',
      rto_delivered: 'RTO delivered',
    };
    const actorFor = (status: OrderStatus) =>
      ['packed', 'shipped', 'cancelled'].includes(status) ? staff.order_manager : null;
    const sourceFor = (status: OrderStatus, cod: boolean): (typeof s.orderEventSource.enumValues)[number] => {
      if (status === 'confirmed') return cod ? 'system' : 'cashfree';
      if (['packed', 'shipped', 'cancelled'].includes(status)) return 'admin';
      if (status === 'returned') return 'system';
      return 'delhivery';
    };

    for (const [index, target] of targets.entries()) {
      const customer = customers[index % customers.length];
      const place = PLACES[index % PLACES.length];
      const path = pathTo(target);
      const isCod = index % 5 < 3 && !['payment_failed'].includes(target);
      const items = [pick(variants), ...(random() < 0.35 ? [pick(variants)] : [])].filter(
        (item, i, all) => all.findIndex((other) => other.id === item.id) === i,
      );
      const lines = items.map((item) => ({ ...item, quantity: random() < 0.2 ? 2 : 1 }));
      const subtotal = lines.reduce((sum, line) => sum + line.price * line.quantity, 0);
      const codFee = isCod ? 3500 : 0;
      const placedAt = new Date(now - (targets.length - index) * 7 * 3_600_000 - Math.floor(random() * 3_600_000));
      const [{ seq }] = await tx.execute<{ seq: string }>(sql`SELECT nextval('order_number_seq') AS seq`);
      const reachedPaid = path.includes('confirmed');
      const paymentStatus = isCod
        ? target === 'delivered' || target === 'returned'
          ? 'cod_collected'
          : 'cod_pending'
        : target === 'payment_failed'
          ? 'failed'
          : target === 'returned'
            ? 'refunded'
            : reachedPaid
              ? 'paid'
              : 'pending';

      const [o] = await tx
        .insert(s.order)
        .values({
          orderNumber: formatOrderNumber(new Date(placedAt).getFullYear(), Number(seq)),
          userId: customer.id,
          status: target,
          paymentMethod: isCod ? 'cod' : 'prepaid',
          paymentStatus,
          subtotalPaise: subtotal,
          codFeePaise: codFee,
          totalPaise: subtotal + codFee,
          shippingAddress: {
            fullName: customer.name,
            phone: customer.phone,
            line1: `${10 + index}-4-${7 + index}, Station Road`,
            city: place.city,
            district: place.district,
            state: 'Andhra Pradesh',
            pincode: place.pincode,
          },
          customerName: customer.name,
          customerPhone: customer.phone,
          district: place.district,
          zone: place.zone,
          placedAt,
          deliveredAt: path.includes('delivered') ? new Date(placedAt.getTime() + 2 * 86_400_000) : null,
          cancelledAt: target === 'cancelled' ? new Date(placedAt.getTime() + 3_600_000) : null,
          cancelReason: target === 'cancelled' ? 'Customer changed their mind' : null,
        })
        .returning();

      const orderItems = await tx
        .insert(s.orderItem)
        .values(
          lines.map((line) => ({
            orderId: o.id,
            variantId: line.id,
            productName: line.productName,
            size: line.size,
            sku: line.sku,
            unitPricePaise: line.price,
            quantity: line.quantity,
            lineTotalPaise: line.price * line.quantity,
          })),
        )
        .returning();

      // History along the path, an hour or more apart.
      for (let step = 1; step < path.length; step++) {
        await tx.insert(s.orderStatusHistory).values({
          orderId: o.id,
          fromStatus: path[step - 1],
          toStatus: path[step],
          source: sourceFor(path[step], isCod),
          actorUserId: actorFor(path[step]),
          createdAt: new Date(placedAt.getTime() + step * 5 * 3_600_000),
        });
      }

      if (!isCod) {
        await tx.insert(s.payment).values({
          orderId: o.id,
          providerOrderId: `cf_order_${o.orderNumber}`,
          providerPaymentId: reachedPaid ? `cf_pay_${Number(seq) * 7919}` : null,
          method: pick(['upi', 'upi', 'card', 'netbanking']),
          amountPaise: subtotal,
          status: target === 'payment_failed' ? 'failed' : reachedPaid ? 'success' : 'pending',
        });
      }

      if (path.includes('shipped')) {
        const scans = path.filter((status) => scanSteps[status]);
        const last = scans[scans.length - 1];
        const [shipment] = await tx
          .insert(s.shipment)
          .values({
            orderId: o.id,
            awb: `1490${String(Number(seq)).padStart(9, '0')}`,
            status: scanSteps[last] ?? 'Manifested',
            lastScanStatus: scanSteps[last],
            lastScanLocation: `${place.city} Hub`,
            lastScanAt: new Date(placedAt.getTime() + path.indexOf(last) * 5 * 3_600_000),
            codAmountPaise: isCod ? subtotal + codFee : 0,
            weightGrams: 450,
          })
          .returning();
        for (const status of scans) {
          await tx.insert(s.shipmentEvent).values({
            shipmentId: shipment.id,
            status: scanSteps[status] as string,
            statusCode: status.toUpperCase(),
            location: status === 'shipped' ? 'Visakhapatnam Hub' : `${place.city} Hub`,
            scannedAt: new Date(placedAt.getTime() + path.indexOf(status) * 5 * 3_600_000),
          });
        }
      }

      // Returns: one open request on a delivered order, one completed with a refund.
      if (target === 'returned' || (target === 'delivered' && index === targets.indexOf('delivered'))) {
        const done = target === 'returned';
        const [request] = await tx
          .insert(s.returnRequest)
          .values({
            orderId: o.id,
            userId: customer.id,
            status: done ? 'refunded' : 'requested',
            reason: done ? 'Size too small' : 'Colour different from photo',
            refundMode: isCod ? 'cashgram' : 'instant_upi',
            qcPassed: done ? true : null,
          })
          .returning();
        await tx
          .insert(s.returnItem)
          .values({ returnRequestId: request.id, orderItemId: orderItems[0].id, quantity: 1 });
        if (done) {
          await tx.insert(s.refund).values({
            orderId: o.id,
            returnRequestId: request.id,
            amountPaise: orderItems[0].unitPricePaise,
            mode: isCod ? 'cashgram' : 'instant_upi',
            status: 'succeeded',
            initiatedBy: null,
            completedAt: new Date(placedAt.getTime() + 4 * 86_400_000),
          });
        }
      }
    }

    // Placeholder CMS pages for the Cashfree website review checklist.
    for (const [slug, title] of [
      ['about', 'About us'],
      ['contact', 'Contact us'],
      ['faq', 'FAQ'],
      ['shipping-policy', 'Shipping policy'],
      ['return-policy', 'Return and refund policy'],
      ['privacy', 'Privacy policy'],
      ['terms', 'Terms and conditions'],
    ]) {
      await tx
        .insert(s.cmsPage)
        .values({ slug, title, bodyMarkdown: `# ${title}\n\nDraft — replace before launch.` })
        .onConflictDoNothing();
    }
  });

  const counts = await db.execute<{ status: string; count: string }>(
    sql`SELECT status, count(*) FROM "order" GROUP BY status ORDER BY status`,
  );
  console.info('✓ Seeded orders by status:');
  for (const row of counts) console.info(`   ${row.status.padEnd(18)} ${row.count}`);
  console.info(`\n  Staff logins (dev only), password "${STAFF_PASSWORD}":`);
  for (const role of ['super_admin', 'admin', 'order_manager', 'catalog_manager', 'support']) {
    console.info(`   ${role.padEnd(16)} ${role.replace('_', '.')}@seed.wrrapwear.test`);
  }
  process.exit(0);
}

main().catch((error) => {
  console.error('✗ Seed failed:', error instanceof Error ? error.message : error);
  process.exit(1);
});
