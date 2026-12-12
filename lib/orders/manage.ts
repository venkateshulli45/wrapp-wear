import 'server-only';
import { eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { type AuditActor, recordAudit } from '@/lib/audit';
import { db } from '@/lib/db';
import { type Carrier, order, shipment } from '@/lib/db/schema';
import type { Role } from '@/lib/permissions';
import { GuardError } from '@/lib/users/guards';
import { MANUAL_TRANSITIONS, type OrderStatus } from './state';
import { OrderTransitionError, transitionOrder } from './transition';

/** Staff actions on orders (spec §3 Order tracking). The state machine itself lives in transition.ts. */

export type OrderCtx = { staff: { id: string; role: Role; name: string }; actor: AuditActor };

const AWB_PATTERN = /^[A-Za-z0-9]{6,30}$/;

export async function changeOrderStatusCore(
  ctx: OrderCtx,
  input: {
    orderId: string;
    to: OrderStatus;
    expectedFrom: OrderStatus;
    note?: string;
    carrier?: Carrier;
    awb?: string;
  },
): Promise<void> {
  if (!MANUAL_TRANSITIONS[input.expectedFrom]?.includes(input.to)) {
    throw new GuardError('This change comes from Delhivery or Cashfree, not from the admin.');
  }
  const [current] = await db
    .select({ paymentMethod: order.paymentMethod, totalPaise: order.totalPaise })
    .from(order)
    .where(eq(order.id, input.orderId));
  if (!current) throw new GuardError('That order no longer exists.');

  const note = input.note?.trim() || undefined;
  if (input.expectedFrom === 'pending_payment' && input.to === 'confirmed' && current.paymentMethod !== 'cod') {
    throw new GuardError('Online orders are confirmed when Cashfree reports the payment.');
  }
  if (input.to === 'cancelled' && !note) throw new GuardError('Add a reason for cancelling.');

  let awb: string | null = null;
  const carrier: Carrier = input.carrier ?? 'delhivery';
  if (input.to === 'shipped') {
    awb = input.awb?.trim() || null;
    if (carrier === 'delhivery' && !awb) throw new GuardError('Enter the AWB number from the Delhivery label.');
    if (awb && !AWB_PATTERN.test(awb)) throw new GuardError('An AWB is 6 to 30 letters and numbers, without spaces.');
    if (awb) {
      const [taken] = await db
        .select({ orderNumber: order.orderNumber })
        .from(shipment)
        .innerJoin(order, eq(order.id, shipment.orderId))
        .where(eq(shipment.awb, awb));
      if (taken) throw new GuardError(`That AWB is already on order ${taken.orderNumber}.`);
    }
  }

  try {
    await transitionOrder({
      orderId: input.orderId,
      to: input.to,
      expectedFrom: input.expectedFrom,
      source: 'admin',
      actor: ctx.actor,
      note: note ?? (awb ? `AWB ${awb}` : carrier === 'local' && input.to === 'shipped' ? 'Local delivery' : undefined),
      // The shipment row commits with the status change, so an order is never shipped without one.
      inTransaction:
        input.to === 'shipped'
          ? async (tx) => {
              await tx.insert(shipment).values({
                orderId: input.orderId,
                direction: 'forward',
                carrier,
                awb,
                status: 'Manifested',
                codAmountPaise: current.paymentMethod === 'cod' ? current.totalPaise : 0,
              });
            }
          : undefined,
    });
  } catch (error) {
    if (awb && isUniqueViolation(error, 'shipment_awb_unique')) {
      const [taken] = await db
        .select({ orderNumber: order.orderNumber })
        .from(shipment)
        .innerJoin(order, eq(order.id, shipment.orderId))
        .where(eq(shipment.awb, awb));
      throw new GuardError(`That AWB is already on order ${taken?.orderNumber ?? 'another order'}.`);
    }
    throw error;
  }
}

function isUniqueViolation(error: unknown, constraint: string): boolean {
  for (
    let current: unknown = error;
    current && typeof current === 'object';
    current = (current as { cause?: unknown }).cause
  ) {
    const pg = current as { code?: string; constraint_name?: string; constraint?: string };
    if (pg.code === '23505' && (pg.constraint_name ?? pg.constraint) === constraint) return true;
  }
  return false;
}

export async function bulkMarkPackedCore(
  ctx: OrderCtx,
  input: { orderIds: string[] },
): Promise<{ packed: number; skipped: { orderNumber: string; reason: string }[] }> {
  const ids = z.array(z.uuid()).max(200, 'Pack at most 200 orders at a time.').parse(input.orderIds);
  const numbers = new Map(
    (await db.select({ id: order.id, orderNumber: order.orderNumber }).from(order).where(inArray(order.id, ids))).map(
      (row) => [row.id, row.orderNumber],
    ),
  );
  let packed = 0;
  const skipped: { orderNumber: string; reason: string }[] = [];
  for (const id of ids) {
    try {
      await transitionOrder({
        orderId: id,
        to: 'packed',
        expectedFrom: 'confirmed',
        source: 'admin',
        actor: ctx.actor,
      });
      packed++;
    } catch (error) {
      if (!(error instanceof OrderTransitionError)) throw error;
      skipped.push({ orderNumber: numbers.get(id) ?? id, reason: error.message });
    }
  }
  return { packed, skipped };
}

export async function addOrderNoteCore(ctx: OrderCtx, input: { orderId: string; note: string }): Promise<void> {
  const note = input.note.trim().replace(/\s*\n\s*/g, ' ');
  if (!note) throw new GuardError('Write a note first.');
  if (note.length > 1000) throw new GuardError('Keep notes under 1,000 characters.');
  const stamp = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(new Date());
  const line = `[${stamp}] ${ctx.staff.name}: ${note}`;

  await db.transaction(async (tx) => {
    const updated = await tx
      .update(order)
      .set({
        internalNotes: sql`CASE WHEN ${order.internalNotes} = '' THEN ${line} ELSE ${order.internalNotes} || E'\n' || ${line} END`,
        updatedAt: new Date(),
      })
      .where(eq(order.id, input.orderId))
      .returning({ id: order.id });
    if (updated.length === 0) throw new GuardError('That order no longer exists.');
    await recordAudit(tx, {
      actor: ctx.actor,
      action: 'order.note_added',
      entityType: 'order',
      entityId: input.orderId,
      after: { note },
    });
  });
}
