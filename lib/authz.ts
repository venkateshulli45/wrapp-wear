import 'server-only';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { type AuditActor, getRequestActor } from '@/lib/audit';
import { evaluateStaffAccess, type StaffAccessOutcome } from '@/lib/authz-decision';
import { db } from '@/lib/db';
import { and, eq, gt, inArray } from 'drizzle-orm';
import { session as sessionTable } from '@/lib/db/schema';
import { can, type Permission, type Role } from '@/lib/permissions';
import { getSession } from '@/lib/session';
import { sessionsBeyondLimit } from '@/lib/sessions/policy';
import { getSetting } from '@/lib/settings';

export type StaffUser = {
  id: string;
  name: string;
  email: string;
  role: Exclude<Role, 'customer'>;
  twoFactorEnabled: boolean;
  sessionId: string;
  impersonatedBy: string | null;
};

import { ForbiddenError } from '@/lib/errors';

export { ForbiddenError };

type Resolved = { outcome: StaffAccessOutcome; staff: StaffUser | null };

/** Evaluates the current request once per render (React cache), revoking stale sessions. */
const resolveStaff = cache(async (): Promise<Resolved> => {
  const current = await getSession();
  const [policy, require2fa] = await Promise.all([
    getSetting('security.sessions'),
    getSetting('security.staff_2fa_required'),
  ]);
  const now = new Date();
  const user = current?.user ?? null;
  const session = current?.session ?? null;
  const { outcome, touch } = evaluateStaffAccess({
    user: user && { role: user.role, banned: user.banned, twoFactorEnabled: user.twoFactorEnabled },
    session: session && { createdAt: new Date(session.createdAt), updatedAt: new Date(session.updatedAt) },
    policy,
    require2fa,
    now,
  });

  if (session && (outcome === 'idle' || outcome === 'expired' || outcome === 'banned')) {
    await db.delete(sessionTable).where(eq(sessionTable.id, session.id));
  }
  if (session && user && outcome === 'ok') {
    // Device limit, enforced only after a full sign-in (password and two-step code).
    const active = await db
      .select({ id: sessionTable.id, createdAt: sessionTable.createdAt })
      .from(sessionTable)
      .where(and(eq(sessionTable.userId, user.id), gt(sessionTable.expiresAt, now)));
    const extra = sessionsBeyondLimit(active, policy.maxStaffSessions, session.id);
    if (extra.length > 0) await db.delete(sessionTable).where(inArray(sessionTable.id, extra));
  }
  if (session && touch) {
    await db.update(sessionTable).set({ updatedAt: now }).where(eq(sessionTable.id, session.id));
  }

  const staff =
    user && session && (outcome === 'ok' || outcome === 'needs_2fa')
      ? {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role as StaffUser['role'],
          twoFactorEnabled: Boolean(user.twoFactorEnabled),
          sessionId: session.id,
          impersonatedBy: (session as { impersonatedBy?: string | null }).impersonatedBy ?? null,
        }
      : null;
  return { outcome, staff };
});

const REDIRECTS: Record<StaffAccessOutcome, string> = {
  ok: '/admin',
  signed_out: '/admin/login',
  idle: '/admin/login?reason=idle',
  expired: '/admin/login?reason=expired',
  needs_2fa: '/admin/two-factor/setup',
  not_staff: '/admin/forbidden',
  banned: '/admin/forbidden',
  forbidden: '/admin/forbidden',
};

function redirectFor(outcome: StaffAccessOutcome): never {
  redirect(REDIRECTS[outcome]);
}

/** For admin pages and layouts: the signed-in staff member, or a redirect. */
export async function requireStaff(): Promise<StaffUser> {
  const { outcome, staff } = await resolveStaff();
  if (outcome !== 'ok' || !staff) redirectFor(outcome);
  return staff;
}

/** Like requireStaff(), plus a permission check (redirects to /admin/forbidden). */
export async function requirePermission(permission: Permission): Promise<StaffUser> {
  const staff = await requireStaff();
  if (!can(staff.role, permission)) redirect('/admin/forbidden');
  return staff;
}

/**
 * For the 2FA setup page: a staff member who may still lack 2FA.
 * Returns null when there is no usable staff session.
 */
export async function getStaffAllowingMissing2fa(): Promise<StaffUser | null> {
  const { outcome, staff } = await resolveStaff();
  return outcome === 'ok' || outcome === 'needs_2fa' ? staff : null;
}

/** For server actions and route handlers: throws ForbiddenError instead of redirecting. */
export async function authorizeAction(permission?: Permission): Promise<{ staff: StaffUser; actor: AuditActor }> {
  const { outcome, staff } = await resolveStaff();
  if (outcome === 'signed_out' || outcome === 'idle' || outcome === 'expired') {
    throw new ForbiddenError('Your session has ended. Sign in again.');
  }
  if (outcome !== 'ok' || !staff) throw new ForbiddenError();
  if (permission && !can(staff.role, permission)) throw new ForbiddenError();
  return { staff, actor: await getRequestActor(staff.id) };
}
