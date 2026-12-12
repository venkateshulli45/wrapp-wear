import 'server-only';
import { and, count, desc, eq, gt, ilike, ne, or, type SQL } from 'drizzle-orm';
import { db } from '@/lib/db';
import { session, user } from '@/lib/db/schema';
import { parseUserAgent } from './policy';

export const SESSIONS_PAGE_SIZE = 30;

export type SessionScope = 'all' | 'staff' | 'customers';

/** Active sessions with who owns them and a readable device summary. */
export async function listActiveSessions(input: {
  scope: SessionScope;
  q?: string;
  page: number;
  currentSessionId: string;
  userId?: string;
}) {
  const conditions: SQL[] = [gt(session.expiresAt, new Date())];
  if (input.scope === 'staff') conditions.push(ne(user.role, 'customer'));
  if (input.scope === 'customers') conditions.push(eq(user.role, 'customer'));
  if (input.userId) conditions.push(eq(session.userId, input.userId));
  const term = input.q?.trim();
  if (term) {
    conditions.push(
      or(ilike(user.name, `%${term}%`), ilike(user.email, `%${term}%`), ilike(session.ipAddress, `%${term}%`)) as SQL,
    );
  }
  const where = and(...conditions);

  const [rows, [{ total }]] = await Promise.all([
    db
      .select({
        id: session.id,
        userId: session.userId,
        userName: user.name,
        userEmail: user.email,
        role: user.role,
        ip: session.ipAddress,
        userAgent: session.userAgent,
        createdAt: session.createdAt,
        updatedAt: session.updatedAt,
        expiresAt: session.expiresAt,
        impersonatedBy: session.impersonatedBy,
      })
      .from(session)
      .innerJoin(user, eq(user.id, session.userId))
      .where(where)
      .orderBy(desc(session.updatedAt))
      .limit(SESSIONS_PAGE_SIZE)
      .offset((input.page - 1) * SESSIONS_PAGE_SIZE),
    db.select({ total: count() }).from(session).innerJoin(user, eq(user.id, session.userId)).where(where),
  ]);

  return {
    total,
    rows: rows.map(({ userAgent, ...row }) => ({
      ...row,
      ...parseUserAgent(userAgent),
      isCurrent: row.id === input.currentSessionId,
    })),
  };
}

export type SessionRow = Awaited<ReturnType<typeof listActiveSessions>>['rows'][number];
