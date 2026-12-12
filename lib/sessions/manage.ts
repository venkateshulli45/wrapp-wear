import 'server-only';
import { and, eq, gt, inArray } from 'drizzle-orm';
import { type AuditActor, recordAudit } from '@/lib/audit';
import { db } from '@/lib/db';
import { session, user } from '@/lib/db/schema';
import { ForbiddenError } from '@/lib/errors';
import { can, canManageRole, isRole, type Role } from '@/lib/permissions';
import { GuardError } from '@/lib/users/guards';
import { selectSessionsForBulkRevoke } from './bulk';

/** Signing people out (spec §3 Sessions page). Own sessions are always yours to end. */

export type SessionCtx = { staff: { id: string; role: Role; sessionId: string }; actor: AuditActor };

function assertCanSignOut(ctx: SessionCtx, target: { id: string; role: string }) {
  if (target.id === ctx.staff.id) return;
  if (!can(ctx.staff.role, 'sessions:manage')) throw new ForbiddenError();
  if (!isRole(target.role) || !canManageRole(ctx.staff.role, target.role)) throw new ForbiddenError();
}

export async function revokeSessionCore(ctx: SessionCtx, input: { sessionId: string }) {
  const [row] = await db
    .select({ id: session.id, userId: session.userId, role: user.role })
    .from(session)
    .innerJoin(user, eq(user.id, session.userId))
    .where(eq(session.id, input.sessionId));
  if (!row) throw new GuardError('That session has already ended.');
  assertCanSignOut(ctx, { id: row.userId, role: row.role });

  await db.transaction(async (tx) => {
    await tx.delete(session).where(eq(session.id, row.id));
    await recordAudit(tx, {
      actor: ctx.actor,
      action: 'session.revoked',
      entityType: 'user',
      entityId: row.userId,
      before: { sessionId: row.id },
    });
  });
  return { signedOutSelf: row.id === ctx.staff.sessionId };
}

export async function revokeAllForUserCore(ctx: SessionCtx, input: { userId: string }) {
  const [target] = await db.select({ id: user.id, role: user.role }).from(user).where(eq(user.id, input.userId));
  if (!target) throw new GuardError('That user no longer exists.');
  assertCanSignOut(ctx, target);

  return db.transaction(async (tx) => {
    const removed = await tx.delete(session).where(eq(session.userId, target.id)).returning({ id: session.id });
    await recordAudit(tx, {
      actor: ctx.actor,
      action: 'session.revoked_all_for_user',
      entityType: 'user',
      entityId: target.id,
      after: { revoked: removed.length },
    });
    return { revoked: removed.length, signedOutSelf: target.id === ctx.staff.id };
  });
}

export async function revokeAllInScopeCore(ctx: SessionCtx, input: { scope: 'staff' | 'customers' }) {
  if (input.scope !== 'staff' && input.scope !== 'customers') throw new GuardError('Choose staff or customers.');
  const active = await db
    .select({ id: session.id, userId: session.userId, role: user.role })
    .from(session)
    .innerJoin(user, eq(user.id, session.userId))
    .where(gt(session.expiresAt, new Date()));
  const ids = selectSessionsForBulkRevoke(active, input.scope, ctx.staff.sessionId, ctx.staff.role);

  return db.transaction(async (tx) => {
    if (ids.length > 0) await tx.delete(session).where(and(inArray(session.id, ids)));
    await recordAudit(tx, {
      actor: ctx.actor,
      action: 'session.bulk_revoked',
      entityType: 'session',
      entityId: input.scope,
      after: { scope: input.scope, revoked: ids.length },
    });
    return { revoked: ids.length };
  });
}
