import 'server-only';
import { and, count, desc, eq, gte, like, lte, ne, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { db } from '@/lib/db';
import { auditLog, user } from '@/lib/db/schema';

export const AUDIT_PAGE_SIZE = 50;

export const AUDIT_ACTION_GROUPS = [
  { prefix: 'order.', label: 'Orders' },
  { prefix: 'user.', label: 'Users' },
  { prefix: 'staff.', label: 'Staff' },
  { prefix: 'session.', label: 'Sessions' },
  { prefix: 'setting.', label: 'Settings' },
  { prefix: 'integration.', label: 'External apps' },
] as const;

export type AuditFilters = {
  page: number;
  actorId?: string;
  actionPrefix?: string;
  entityId?: string;
  from?: Date;
  to?: Date;
};

export async function listAuditEntries(filters: AuditFilters) {
  const conditions: SQL[] = [];
  if (filters.actorId) conditions.push(eq(auditLog.actorUserId, filters.actorId));
  if (filters.actionPrefix && AUDIT_ACTION_GROUPS.some((group) => group.prefix === filters.actionPrefix)) {
    conditions.push(like(auditLog.action, `${filters.actionPrefix}%`));
  }
  if (filters.entityId) conditions.push(eq(auditLog.entityId, filters.entityId));
  if (filters.from) conditions.push(gte(auditLog.createdAt, filters.from));
  if (filters.to) conditions.push(lte(auditLog.createdAt, filters.to));
  const where = conditions.length ? and(...conditions) : undefined;

  const actor = alias(user, 'actor');
  const [rows, [{ total }]] = await Promise.all([
    db
      .select({
        id: auditLog.id,
        action: auditLog.action,
        entityType: auditLog.entityType,
        entityId: auditLog.entityId,
        before: auditLog.before,
        after: auditLog.after,
        ip: auditLog.ip,
        createdAt: auditLog.createdAt,
        actorUserId: auditLog.actorUserId,
        actorName: actor.name,
      })
      .from(auditLog)
      .leftJoin(actor, eq(actor.id, auditLog.actorUserId))
      .where(where)
      .orderBy(desc(auditLog.createdAt))
      .limit(AUDIT_PAGE_SIZE)
      .offset((filters.page - 1) * AUDIT_PAGE_SIZE),
    db.select({ total: count() }).from(auditLog).where(where),
  ]);
  return { rows, total };
}

/** Staff who appear in the log, for the actor filter. */
export async function listAuditActors() {
  return db
    .selectDistinct({ id: user.id, name: user.name })
    .from(auditLog)
    .innerJoin(user, eq(user.id, auditLog.actorUserId))
    .where(ne(user.role, 'customer'))
    .orderBy(user.name);
}
