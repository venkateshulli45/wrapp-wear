import 'server-only';
import { and, asc, count, desc, eq, gt, ilike, isNull, ne, or, type SQL, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { db } from '@/lib/db';
import { auditLog, order, session, staffInvitation, user } from '@/lib/db/schema';
import { digitsOnly } from '@/lib/format';

export const CUSTOMERS_PAGE_SIZE = 25;

export async function listStaff() {
  return db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      twoFactorEnabled: user.twoFactorEnabled,
      banned: user.banned,
      lastLoginAt: user.lastLoginAt,
    })
    .from(user)
    .where(ne(user.role, 'customer'))
    .orderBy(asc(user.name));
}

export async function listPendingInvites() {
  const inviter = alias(user, 'inviter');
  return db
    .select({
      id: staffInvitation.id,
      email: staffInvitation.email,
      role: staffInvitation.role,
      expiresAt: staffInvitation.expiresAt,
      createdAt: staffInvitation.createdAt,
      invitedByName: inviter.name,
    })
    .from(staffInvitation)
    .leftJoin(inviter, eq(inviter.id, staffInvitation.invitedBy))
    .where(and(isNull(staffInvitation.acceptedAt), isNull(staffInvitation.revokedAt)))
    .orderBy(desc(staffInvitation.createdAt));
}

/** Customers with order count and the value of their delivered orders. */
export async function listCustomers({ q, page }: { q?: string; page: number }) {
  const conditions: SQL[] = [eq(user.role, 'customer')];
  const term = q?.trim();
  if (term) {
    const digits = digitsOnly(term);
    const matches: SQL[] = [ilike(user.name, `%${term}%`), ilike(user.email, `%${term}%`)];
    if (digits.length >= 4) {
      matches.push(sql`regexp_replace(coalesce(${user.phoneNumber}, ''), '\\D', '', 'g') LIKE ${`%${digits}%`}`);
    }
    conditions.push(or(...matches) as SQL);
  }
  const where = and(...conditions);

  const stats = db
    .select({
      userId: order.userId,
      orders: count().as('orders'),
      lifetimePaise: sql<number>`coalesce(sum(${order.totalPaise}) filter (where ${order.status} = 'delivered'), 0)`
        .mapWith(Number)
        .as('lifetime_paise'),
    })
    .from(order)
    .groupBy(order.userId)
    .as('stats');

  const [rows, [{ total }]] = await Promise.all([
    db
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        phoneNumber: user.phoneNumber,
        banned: user.banned,
        lastLoginAt: user.lastLoginAt,
        createdAt: user.createdAt,
        orders: sql<number>`coalesce(${stats.orders}, 0)`.mapWith(Number),
        lifetimePaise: sql<number>`coalesce(${stats.lifetimePaise}, 0)`.mapWith(Number),
      })
      .from(user)
      .leftJoin(stats, eq(stats.userId, user.id))
      .where(where)
      .orderBy(desc(user.createdAt))
      .limit(CUSTOMERS_PAGE_SIZE)
      .offset((page - 1) * CUSTOMERS_PAGE_SIZE),
    db.select({ total: count() }).from(user).where(where),
  ]);
  return { rows, total };
}

export async function getUserDetail(id: string) {
  const [found] = await db.select().from(user).where(eq(user.id, id));
  if (!found) return null;

  const actor = alias(user, 'actor');
  const [orders, activity, [{ activeSessions }]] = await Promise.all([
    db
      .select({
        id: order.id,
        orderNumber: order.orderNumber,
        status: order.status,
        totalPaise: order.totalPaise,
        paymentMethod: order.paymentMethod,
        placedAt: order.placedAt,
      })
      .from(order)
      .where(eq(order.userId, id))
      .orderBy(desc(order.placedAt))
      .limit(10),
    db
      .select({
        id: auditLog.id,
        action: auditLog.action,
        createdAt: auditLog.createdAt,
        actorName: actor.name,
        actorUserId: auditLog.actorUserId,
        entityId: auditLog.entityId,
        after: auditLog.after,
      })
      .from(auditLog)
      .leftJoin(actor, eq(actor.id, auditLog.actorUserId))
      .where(or(and(eq(auditLog.entityType, 'user'), eq(auditLog.entityId, id)), eq(auditLog.actorUserId, id)))
      .orderBy(desc(auditLog.createdAt))
      .limit(20),
    db
      .select({ activeSessions: count() })
      .from(session)
      .where(and(eq(session.userId, id), gt(session.expiresAt, new Date()))),
  ]);
  return { user: found, orders, activity, activeSessions };
}
