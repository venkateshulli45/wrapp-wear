import { and, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/lib/db';
import { auditLog, session, staffInvitation, twoFactor, user } from '@/lib/db/schema';
import type { Role } from '@/lib/permissions';
import { createUser } from '@/test/fixtures';
import { LAST_SUPER_ADMIN_MESSAGE } from './guards';
import {
  acceptInviteCore,
  banUserCore,
  changeRoleCore,
  inviteStaffCore,
  removeStaffCore,
  resetTwoFactorCore,
  revokeInviteCore,
  unbanUserCore,
} from './manage';

const ctxFor = (u: { id: string; role: string }) => ({
  staff: { id: u.id, role: u.role as Role },
  actor: { userId: u.id, ip: '127.0.0.1' },
});

async function addSession(userId: string) {
  await db.insert(session).values({
    id: crypto.randomUUID(),
    userId,
    token: crypto.randomUUID(),
    expiresAt: new Date(Date.now() + 3_600_000),
  });
}

const tokenFrom = (url: string) => url.split('/').pop() as string;

describe('user management (db)', () => {
  beforeEach(async () => {
    // Each test controls exactly which Super Admins exist.
    await db.update(user).set({ role: 'admin' }).where(eq(user.role, 'super_admin'));
  });

  describe('inviteStaffCore', () => {
    it('stops an admin from inviting another admin', async () => {
      const admin = await createUser({ role: 'admin' });
      await expect(inviteStaffCore(ctxFor(admin), { email: 'new-admin@example.com', role: 'admin' })).rejects.toThrow(
        "You don't have permission to do that.",
      );
    });

    it('creates a 72-hour invite link and audits it', async () => {
      const admin = await createUser({ role: 'admin' });
      const email = `om-${crypto.randomUUID()}@example.com`;
      const { url } = await inviteStaffCore(ctxFor(admin), { email: email.toUpperCase(), role: 'order_manager' });

      expect(url).toMatch(/\/admin\/invite\/[A-Za-z0-9_-]{43}$/);
      const [invite] = await db.select().from(staffInvitation).where(eq(staffInvitation.email, email));
      expect(invite.role).toBe('order_manager');
      const hours = (invite.expiresAt.getTime() - invite.createdAt.getTime()) / 3_600_000;
      expect(Math.round(hours)).toBe(72);
      const [audit] = await db
        .select()
        .from(auditLog)
        .where(and(eq(auditLog.action, 'staff.invited'), eq(auditLog.entityId, invite.id)));
      expect(audit.after).toMatchObject({ email, role: 'order_manager' });
    });

    it('refuses emails that already have an account', async () => {
      const admin = await createUser({ role: 'admin' });
      const customer = await createUser();
      await expect(inviteStaffCore(ctxFor(admin), { email: customer.email, role: 'support' })).rejects.toThrow(
        'This email already has an account. Change their role from their user page instead.',
      );
    });
  });

  describe('acceptInviteCore', () => {
    it('creates the staff account once', async () => {
      const sa = await createUser({ role: 'super_admin' });
      const email = `sup-${crypto.randomUUID()}@example.com`;
      const { url } = await inviteStaffCore(ctxFor(sa), { email, role: 'support' });

      const accepted = await acceptInviteCore({
        token: tokenFrom(url),
        name: 'New Support',
        password: 'long-enough-pw-1',
      });
      expect(accepted.email).toBe(email);
      const [created] = await db.select().from(user).where(eq(user.email, email));
      expect(created.role).toBe('support');
      await expect(
        acceptInviteCore({ token: tokenFrom(url), name: 'Again', password: 'long-enough-pw-1' }),
      ).rejects.toThrow('This invite has already been used.');
    });

    it('rejects expired, revoked and unknown invites', async () => {
      const sa = await createUser({ role: 'super_admin' });
      const expired = await inviteStaffCore(ctxFor(sa), {
        email: `x-${crypto.randomUUID()}@example.com`,
        role: 'support',
      });
      await db
        .update(staffInvitation)
        .set({ expiresAt: new Date(Date.now() - 1000) })
        .where(eq(staffInvitation.id, expired.inviteId));
      await expect(
        acceptInviteCore({ token: tokenFrom(expired.url), name: 'Late', password: 'long-enough-pw-1' }),
      ).rejects.toThrow('This invite has expired. Ask for a new one.');

      const revoked = await inviteStaffCore(ctxFor(sa), {
        email: `y-${crypto.randomUUID()}@example.com`,
        role: 'support',
      });
      await revokeInviteCore(ctxFor(sa), { id: revoked.inviteId });
      await expect(
        acceptInviteCore({ token: tokenFrom(revoked.url), name: 'Nope', password: 'long-enough-pw-1' }),
      ).rejects.toThrow('This invite link is not valid.');

      await expect(acceptInviteCore({ token: 'nope', name: 'Nope', password: 'long-enough-pw-1' })).rejects.toThrow(
        'This invite link is not valid.',
      );
    });

    it('requires a 12-character password', async () => {
      const sa = await createUser({ role: 'super_admin' });
      const { url } = await inviteStaffCore(ctxFor(sa), {
        email: `z-${crypto.randomUUID()}@example.com`,
        role: 'support',
      });
      await expect(acceptInviteCore({ token: tokenFrom(url), name: 'Short', password: 'short' })).rejects.toThrow(
        'Use at least 12 characters for your password.',
      );
    });
  });

  describe('changeRoleCore', () => {
    it('refuses to demote the only Super Admin, even themselves', async () => {
      const sa = await createUser({ role: 'super_admin' });
      await expect(changeRoleCore(ctxFor(sa), { userId: sa.id, role: 'admin' })).rejects.toThrow(
        LAST_SUPER_ADMIN_MESSAGE,
      );
    });

    it('demotes a Super Admin when another remains and audits before/after', async () => {
      const sa1 = await createUser({ role: 'super_admin' });
      const sa2 = await createUser({ role: 'super_admin' });
      await changeRoleCore(ctxFor(sa1), { userId: sa2.id, role: 'admin' });

      const [row] = await db.select().from(user).where(eq(user.id, sa2.id));
      expect(row.role).toBe('admin');
      const [audit] = await db
        .select()
        .from(auditLog)
        .where(and(eq(auditLog.action, 'user.role_changed'), eq(auditLog.entityId, sa2.id)));
      expect(audit).toMatchObject({ before: { role: 'super_admin' }, after: { role: 'admin' }, actorUserId: sa1.id });
    });

    it('stops an admin from promoting anyone to admin', async () => {
      const admin = await createUser({ role: 'admin' });
      const support = await createUser({ role: 'support' });
      await expect(changeRoleCore(ctxFor(admin), { userId: support.id, role: 'admin' })).rejects.toThrow(
        "You don't have permission to do that.",
      );
    });
  });

  describe('banning', () => {
    it('stops an admin from banning another admin', async () => {
      const admin = await createUser({ role: 'admin' });
      const other = await createUser({ role: 'admin' });
      await expect(banUserCore(ctxFor(admin), { userId: other.id, reason: 'test' })).rejects.toThrow(
        "You don't have permission to do that.",
      );
    });

    it('signs the banned user out everywhere and can be undone', async () => {
      const admin = await createUser({ role: 'admin' });
      const customer = await createUser();
      await addSession(customer.id);
      await addSession(customer.id);

      await banUserCore(ctxFor(admin), { userId: customer.id, reason: 'Fake COD orders', expiresInDays: 7 });
      const [banned] = await db.select().from(user).where(eq(user.id, customer.id));
      expect(banned).toMatchObject({ banned: true, banReason: 'Fake COD orders' });
      expect(banned.banExpires?.getTime()).toBeGreaterThan(Date.now() + 6 * 86_400_000);
      expect(await db.select().from(session).where(eq(session.userId, customer.id))).toHaveLength(0);

      await unbanUserCore(ctxFor(admin), { userId: customer.id });
      const [unbanned] = await db.select().from(user).where(eq(user.id, customer.id));
      expect(unbanned).toMatchObject({ banned: false, banReason: null, banExpires: null });
    });

    it('refuses to let staff ban themselves', async () => {
      const sa = await createUser({ role: 'super_admin' });
      await createUser({ role: 'super_admin' });
      await expect(banUserCore(ctxFor(sa), { userId: sa.id, reason: 'oops' })).rejects.toThrow(
        "You can't ban your own account.",
      );
    });
  });

  describe('removeStaffCore', () => {
    it('turns the person into a banned customer and keeps their history', async () => {
      const sa = await createUser({ role: 'super_admin' });
      const om = await createUser({ role: 'order_manager' });
      await addSession(om.id);
      await removeStaffCore(ctxFor(sa), { userId: om.id });

      const [row] = await db.select().from(user).where(eq(user.id, om.id));
      expect(row).toMatchObject({ role: 'customer', banned: true, banReason: 'Removed from staff' });
      expect(await db.select().from(session).where(eq(session.userId, om.id))).toHaveLength(0);
    });

    it('refuses to remove the only Super Admin', async () => {
      const sa = await createUser({ role: 'super_admin' });
      const admin = await createUser({ role: 'admin' });
      await expect(removeStaffCore(ctxFor(admin), { userId: sa.id })).rejects.toThrow(
        "You don't have permission to do that.",
      );
      await expect(removeStaffCore(ctxFor(sa), { userId: sa.id })).rejects.toThrow("You can't remove yourself.");
    });
  });

  describe('resetTwoFactorCore', () => {
    it('is Super Admin only and clears the second step', async () => {
      const sa = await createUser({ role: 'super_admin' });
      const admin = await createUser({ role: 'admin' });
      const support = await createUser({ role: 'support' });
      await db.update(user).set({ twoFactorEnabled: true }).where(eq(user.id, support.id));
      await db.insert(twoFactor).values({ id: crypto.randomUUID(), userId: support.id, secret: 's', backupCodes: 'b' });

      await expect(resetTwoFactorCore(ctxFor(admin), { userId: support.id })).rejects.toThrow(
        "You don't have permission to do that.",
      );
      await resetTwoFactorCore(ctxFor(sa), { userId: support.id });
      const [row] = await db.select().from(user).where(eq(user.id, support.id));
      expect(row.twoFactorEnabled).toBe(false);
      expect(await db.select().from(twoFactor).where(eq(twoFactor.userId, support.id))).toHaveLength(0);
    });
  });
});
