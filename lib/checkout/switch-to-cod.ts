import 'server-only';
import { and, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { order } from '@/lib/db/schema';
import { transitionOrder } from '@/lib/orders/transition';
import { computeTotals } from '@/lib/pricing';
import { getSetting } from '@/lib/settings';
import { GuardError } from '@/lib/users/guards';

/** After a failed or abandoned online payment: pay on delivery instead (same items, COD pricing). */
export async function switchToCodCore(userId: string, orderNumber: string): Promise<void> {
  const [found] = await db
    .select()
    .from(order)
    .where(and(eq(order.orderNumber, orderNumber), eq(order.userId, userId)));
  if (!found) throw new GuardError('We couldn’t find that order.');
  if (found.status !== 'pending_payment' || found.paymentMethod !== 'prepaid')
    throw new GuardError('This order doesn’t need paying now.');

  const cod = await getSetting('store.cod');
  const totals = computeTotals({
    lines: [{ unitPricePaise: found.subtotalPaise, quantity: 1 }],
    paymentMethod: 'cod',
    cod,
    prepaidDiscount: { enabled: false, percent: 0 },
  });
  if (!totals.codAllowed) throw new GuardError(totals.codBlockedReason as string);

  await transitionOrder({
    orderId: found.id,
    to: 'confirmed',
    expectedFrom: 'pending_payment',
    source: 'customer',
    actor: { userId },
    note: 'Switched to cash on delivery',
    inTransaction: async (tx) => {
      await tx
        .update(order)
        .set({
          paymentMethod: 'cod',
          paymentStatus: 'cod_pending',
          discountPaise: 0,
          codFeePaise: totals.codFeePaise,
          totalPaise: totals.totalPaise,
        })
        .where(eq(order.id, found.id));
    },
  });
}
