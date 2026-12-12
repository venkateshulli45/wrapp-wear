import 'server-only';
import { and, eq, sql } from 'drizzle-orm';
import { type AuditActor, recordAudit } from '@/lib/audit';
import { db, type Tx } from '@/lib/db';
import { type OrderEventSource, order, orderItem, orderStatusHistory, productVariant } from '@/lib/db/schema';
import { canTransition, type OrderStatus, STATUS_LABELS } from './state';

export class OrderTransitionError extends Error {
  constructor(
    readonly code: 'not_found' | 'invalid_transition' | 'stale',
    message: string,
  ) {
    super(message);
    this.name = 'OrderTransitionError';
  }
}

export type TransitionInput = {
  orderId: string;
  to: OrderStatus;
  source: OrderEventSource;
  actor: AuditActor;
  note?: string;
  /** The status the caller saw; a mismatch means someone else changed the order first. */
  expectedFrom?: OrderStatus;
  /** Extra writes that must commit or roll back together with the status change. */
  inTransaction?: (tx: Tx) => Promise<void>;
};

/** Stock is reserved when an order is created, so cancelling before dispatch gives it back. */
const RESTOCK_ON_CANCEL: readonly OrderStatus[] = ['pending_payment', 'payment_failed', 'confirmed', 'packed'];

/** The only writer of order.status: checks the state machine, records history and audit, runs side effects. */
export async function transitionOrder(input: TransitionInput): Promise<{ from: OrderStatus; to: OrderStatus }> {
  const { orderId, to, source, actor, note, expectedFrom, inTransaction } = input;

  return db.transaction(async (tx) => {
    const [current] = await tx.select({ status: order.status }).from(order).where(eq(order.id, orderId)).for('update');
    if (!current) throw new OrderTransitionError('not_found', 'Order not found');

    const from = current.status;
    if (expectedFrom && from !== expectedFrom) {
      throw new OrderTransitionError('stale', `Order is no longer in status ${STATUS_LABELS[expectedFrom]}`);
    }
    if (!canTransition(from, to)) {
      throw new OrderTransitionError(
        'invalid_transition',
        `Can't move an order from ${STATUS_LABELS[from]} to ${STATUS_LABELS[to]}`,
      );
    }

    const now = new Date();
    const updated = await tx
      .update(order)
      .set({
        status: to,
        updatedAt: now,
        ...(to === 'delivered' ? { deliveredAt: now } : {}),
        ...(to === 'cancelled' ? { cancelledAt: now, cancelReason: note ?? null } : {}),
      })
      .where(and(eq(order.id, orderId), eq(order.status, from)))
      .returning({ id: order.id });
    if (updated.length === 0) {
      throw new OrderTransitionError('stale', `Order is no longer in status ${STATUS_LABELS[from]}`);
    }

    await tx.insert(orderStatusHistory).values({
      orderId,
      fromStatus: from,
      toStatus: to,
      source,
      actorUserId: actor.userId,
      note: note ?? null,
    });

    if (to === 'cancelled' && RESTOCK_ON_CANCEL.includes(from)) {
      const items = await tx
        .select({ variantId: orderItem.variantId, quantity: orderItem.quantity })
        .from(orderItem)
        .where(eq(orderItem.orderId, orderId));
      for (const item of items) {
        await tx
          .update(productVariant)
          .set({ stockQty: sql`${productVariant.stockQty} + ${item.quantity}`, updatedAt: now })
          .where(eq(productVariant.id, item.variantId));
      }
    }

    if (inTransaction) await inTransaction(tx);

    if (source === 'admin') {
      await recordAudit(tx, {
        actor,
        action: 'order.status_changed',
        entityType: 'order',
        entityId: orderId,
        before: { status: from },
        after: { status: to, note: note ?? null },
      });
    }

    return { from, to };
  });
}
