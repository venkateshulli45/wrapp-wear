import 'server-only';
import { and, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { order } from '@/lib/db/schema';
import { computeTotals } from '@/lib/pricing';
import { getSetting } from '@/lib/settings';

/** A shopper's own order by number (null for anyone else's), with whether COD is possible now. */
export async function findOwnOrder(userId: string, orderNumber: string) {
  const [found] = await db
    .select()
    .from(order)
    .where(and(eq(order.orderNumber, orderNumber), eq(order.userId, userId)));
  if (!found) return null;
  const cod = await getSetting('store.cod');
  const codAllowed = computeTotals({
    lines: [{ unitPricePaise: found.subtotalPaise, quantity: 1 }],
    paymentMethod: 'cod',
    cod,
    prepaidDiscount: { enabled: false, percent: 0 },
  }).codAllowed;
  return { ...found, codAllowed };
}
