import { and, eq, inArray } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { db } from '@/lib/db';
import { auditLog, session } from '@/lib/db/schema';
import type { Role } from '@/lib/permissions';
import { createUser } from '@/test/fixtures';
import { listActiveSessions } from './queries';
import { revokeAllForUserCore, revokeAllInScopeCore, revokeSessionCore } from './manage';

async function addSession(userId: string, userAgent = 'Mozilla/5.0 (Windows NT 10.0) Chrome/131.0') {
  const [row] = await db
    .insert(session)
    .values({
      id: crypto.randomUUID(),
      userId,
      token: crypto.randomUUID(),
      expiresAt: new Date(Date.now() + 3_600_000),
      userAgent,
      ipAddress: '10.0.0.1',
    })
    .returning();
  return row;
}

const ctxFor = (u: { id: string; role: string }, sessionId = 'none') => ({
  staff: { id: u.id, role: u.role as Role, sessionId },
  actor: { userId: u.id },
});

const remaining = (ids: string[]) => db.select({ id: session.id }).from(session).where(inArray(session.id, ids));

describe('session control (db)', () => {
  it('lets anyone revoke their own session but not a higher role’s', async () => {
    const admin = await createUser({ role: 'admin' });
    const sa = await createUser({ role: 'super_admin' });
    const mine = await addSession(admin.id);
    const theirs = await addSession(sa.id);

    await expect(revokeSessionCore(ctxFor(admin), { sessionId: theirs.id })).rejects.toThrow(
      "You don't have permission to do that.",
    );
    await revokeSessionCore(ctxFor(admin), { sessionId: mine.id });
    expect(await remaining([mine.id, theirs.id])).toEqual([{ id: theirs.id }]);
    const audits = await db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.action, 'session.revoked'), eq(auditLog.entityId, admin.id)));
    expect(audits).toHaveLength(1);
  });

  it('signs a user out of every device', async () => {
    const admin = await createUser({ role: 'admin' });
    const customer = await createUser();
    const a = await addSession(customer.id);
    const b = await addSession(customer.id);
    const result = await revokeAllForUserCore(ctxFor(admin), { userId: customer.id });

    expect(result.revoked).toBe(2);
    expect(await remaining([a.id, b.id])).toEqual([]);
  });

  it('bulk-signs out staff but keeps the current device', async () => {
    const sa = await createUser({ role: 'super_admin' });
    const support = await createUser({ role: 'support' });
    const customer = await createUser();
    const current = await addSession(sa.id);
    const other = await addSession(support.id);
    const shopper = await addSession(customer.id);

    const result = await revokeAllInScopeCore(ctxFor(sa, current.id), { scope: 'staff' });
    expect(result.revoked).toBeGreaterThanOrEqual(1);
    expect(await remaining([current.id, other.id, shopper.id])).toEqual(
      expect.arrayContaining([{ id: current.id }, { id: shopper.id }]),
    );
    expect(await remaining([other.id])).toEqual([]);
  });

  it('lists active sessions with device details', async () => {
    const customer = await createUser({ name: `Lister ${crypto.randomUUID().slice(0, 6)}` });
    await addSession(customer.id, 'Mozilla/5.0 (Linux; Android 14) Chrome/131.0 Mobile Safari/537.36');
    const { rows } = await listActiveSessions({ scope: 'customers', q: customer.name, page: 1, currentSessionId: 'x' });

    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      userName: customer.name,
      browser: 'Chrome',
      os: 'Android',
      device: 'mobile',
      isCurrent: false,
    });
  });
});

describe('session control without the Sessions permission (db)', () => {
  it('lets support end only their own sessions', async () => {
    const support = await createUser({ role: 'support' });
    const customer = await createUser();
    const mine = await addSession(support.id);
    const theirs = await addSession(customer.id);

    await expect(revokeSessionCore(ctxFor(support), { sessionId: theirs.id })).rejects.toThrow(
      "You don't have permission to do that.",
    );
    await expect(revokeSessionCore(ctxFor(support, mine.id), { sessionId: mine.id })).resolves.toEqual({
      signedOutSelf: true,
    });
  });
});
