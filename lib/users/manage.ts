import 'server-only';
import { and, count, eq, gt, isNull, ne, or } from 'drizzle-orm';
import { z } from 'zod';
import { type AuditActor, recordAudit } from '@/lib/audit';
import { db, type Tx } from '@/lib/db';
import { session, staffInvitation, twoFactor, user } from '@/lib/db/schema';
import { getEnv } from '@/lib/env';
import { ForbiddenError } from '@/lib/errors';
import { canManageRole, isRole, isStaff, type Role, STAFF_ROLES } from '@/lib/permissions';
import { createCredentialUser, MIN_STAFF_PASSWORD_LENGTH } from './credentials';
import { assertNotLastSuperAdmin, GuardError } from './guards';
import { createInviteToken, hashInviteToken, INVITE_TTL_HOURS } from './invite-token';

/**
 * Staff and customer access management (spec §3 Users page). Each `…Core` takes the
 * acting staff member explicitly so it can be tested without a request; the server
 * actions in app/(admin)/admin/(shell)/users/actions.ts authorize and call these.
 */

export type ManageCtx = { staff: { id: string; role: Role }; actor: AuditActor };

const staffRoleSchema = z.enum(STAFF_ROLES);
const roleSchema = z.enum(['super_admin', 'admin', 'order_manager', 'catalog_manager', 'support', 'customer']);

async function loadTarget(tx: Tx, userId: string) {
  const [target] = await tx.select().from(user).where(eq(user.id, userId)).for('update');
  if (!target || !isRole(target.role)) throw new GuardError('That user no longer exists.');
  return { ...target, role: target.role as Role, banned: Boolean(target.banned) };
}

async function activeSuperAdminCount(tx: Tx): Promise<number> {
  const [row] = await tx
    .select({ value: count() })
    .from(user)
    .where(and(eq(user.role, 'super_admin'), or(eq(user.banned, false), isNull(user.banned))));
  return row?.value ?? 0;
}

function assertCanManage(ctx: ManageCtx, targetRole: Role) {
  if (!canManageRole(ctx.staff.role, targetRole)) throw new ForbiddenError();
}

async function signOutEverywhere(tx: Tx, userId: string) {
  await tx.delete(session).where(eq(session.userId, userId));
}

export async function inviteStaffCore(
  ctx: ManageCtx,
  input: { email: string; role: string },
): Promise<{ url: string; inviteId: string }> {
  const email = z.email('Enter a valid email address.').parse(input.email.trim().toLowerCase());
  const role = staffRoleSchema.parse(input.role);
  assertCanManage(ctx, role);

  return db.transaction(async (tx) => {
    const [existing] = await tx.select({ id: user.id }).from(user).where(eq(user.email, email));
    if (existing) {
      throw new GuardError('This email already has an account. Change their role from their user page instead.');
    }
    const now = new Date();
    // A new invite replaces any older link for the same email.
    await tx
      .update(staffInvitation)
      .set({ revokedAt: now })
      .where(
        and(eq(staffInvitation.email, email), isNull(staffInvitation.acceptedAt), isNull(staffInvitation.revokedAt)),
      );

    const { token, tokenHash } = createInviteToken();
    const [invite] = await tx
      .insert(staffInvitation)
      .values({
        email,
        role,
        tokenHash,
        invitedBy: ctx.staff.id,
        expiresAt: new Date(now.getTime() + INVITE_TTL_HOURS * 3_600_000),
      })
      .returning({ id: staffInvitation.id });
    await recordAudit(tx, {
      actor: ctx.actor,
      action: 'staff.invited',
      entityType: 'staff_invitation',
      entityId: invite.id,
      after: { email, role },
    });
    return { url: `${getEnv().BETTER_AUTH_URL}/admin/invite/${token}`, inviteId: invite.id };
  });
}

export async function revokeInviteCore(ctx: ManageCtx, input: { id: string }): Promise<void> {
  await db.transaction(async (tx) => {
    const [invite] = await tx.select().from(staffInvitation).where(eq(staffInvitation.id, input.id));
    if (!invite) throw new GuardError('That invite no longer exists.');
    if (isRole(invite.role)) assertCanManage(ctx, invite.role);
    await tx.update(staffInvitation).set({ revokedAt: new Date() }).where(eq(staffInvitation.id, input.id));
    await recordAudit(tx, {
      actor: ctx.actor,
      action: 'staff.invite_revoked',
      entityType: 'staff_invitation',
      entityId: input.id,
      before: { email: invite.email, role: invite.role },
    });
  });
}

/** Looks up a pending invite by its URL token (for the accept page). */
export async function findInvite(token: string) {
  const [invite] = await db
    .select()
    .from(staffInvitation)
    .where(eq(staffInvitation.tokenHash, hashInviteToken(token)));
  if (!invite || invite.revokedAt) return { status: 'invalid' as const };
  if (invite.acceptedAt) return { status: 'used' as const };
  if (invite.expiresAt.getTime() <= Date.now()) return { status: 'expired' as const };
  return { status: 'ok' as const, invite };
}

const INVITE_ERRORS = {
  invalid: 'This invite link is not valid.',
  used: 'This invite has already been used.',
  expired: 'This invite has expired. Ask for a new one.',
};

export async function acceptInviteCore(input: {
  token: string;
  name: string;
  password: string;
}): Promise<{ email: string }> {
  const found = await findInvite(input.token);
  if (found.status !== 'ok') throw new GuardError(INVITE_ERRORS[found.status]);
  const name = input.name.trim();
  if (name.length < 2) throw new GuardError('Enter your name.');
  if (input.password.length < MIN_STAFF_PASSWORD_LENGTH) {
    throw new GuardError(`Use at least ${MIN_STAFF_PASSWORD_LENGTH} characters for your password.`);
  }
  const { invite } = found;
  const role = staffRoleSchema.parse(invite.role);

  return db.transaction(async (tx) => {
    // Claim the invite first so two submissions can't both succeed.
    const claimed = await tx
      .update(staffInvitation)
      .set({ acceptedAt: new Date() })
      .where(
        and(
          eq(staffInvitation.id, invite.id),
          isNull(staffInvitation.acceptedAt),
          isNull(staffInvitation.revokedAt),
          gt(staffInvitation.expiresAt, new Date()),
        ),
      )
      .returning({ id: staffInvitation.id });
    if (claimed.length === 0) throw new GuardError(INVITE_ERRORS.used);

    const created = await createCredentialUser(tx, { email: invite.email, name, password: input.password, role });
    await recordAudit(tx, {
      actor: { userId: created.id },
      action: 'staff.invite_accepted',
      entityType: 'user',
      entityId: created.id,
      after: { email: invite.email, role, invitedBy: invite.invitedBy },
    });
    return { email: invite.email };
  });
}

export async function changeRoleCore(ctx: ManageCtx, input: { userId: string; role: string }): Promise<void> {
  const nextRole = roleSchema.parse(input.role);
  await db.transaction(async (tx) => {
    const target = await loadTarget(tx, input.userId);
    if (target.role === nextRole) return;
    assertCanManage(ctx, target.role);
    assertCanManage(ctx, nextRole);
    assertNotLastSuperAdmin({
      targetRole: target.role,
      targetBanned: target.banned,
      nextRole,
      nextBanned: target.banned,
      activeSuperAdminCount: await activeSuperAdminCount(tx),
    });
    await tx.update(user).set({ role: nextRole }).where(eq(user.id, target.id));
    // A new role starts with a fresh sign-in, so session limits match it.
    if (isStaff(target.role) !== isStaff(nextRole)) await signOutEverywhere(tx, target.id);
    await recordAudit(tx, {
      actor: ctx.actor,
      action: 'user.role_changed',
      entityType: 'user',
      entityId: target.id,
      before: { role: target.role },
      after: { role: nextRole },
    });
  });
}

export async function banUserCore(
  ctx: ManageCtx,
  input: { userId: string; reason: string; expiresInDays?: number | null },
): Promise<void> {
  const reason = input.reason.trim();
  if (!reason) throw new GuardError('Add a reason so other staff know why.');
  if (input.userId === ctx.staff.id) throw new GuardError("You can't ban your own account.");
  const days = input.expiresInDays ?? null;
  if (days !== null && (!Number.isInteger(days) || days < 1 || days > 365)) {
    throw new GuardError('Choose a ban length between 1 and 365 days.');
  }

  await db.transaction(async (tx) => {
    const target = await loadTarget(tx, input.userId);
    assertCanManage(ctx, target.role);
    assertNotLastSuperAdmin({
      targetRole: target.role,
      targetBanned: target.banned,
      nextRole: target.role,
      nextBanned: true,
      activeSuperAdminCount: await activeSuperAdminCount(tx),
    });
    const banExpires = days === null ? null : new Date(Date.now() + days * 86_400_000);
    await tx.update(user).set({ banned: true, banReason: reason, banExpires }).where(eq(user.id, target.id));
    await signOutEverywhere(tx, target.id);
    await recordAudit(tx, {
      actor: ctx.actor,
      action: 'user.banned',
      entityType: 'user',
      entityId: target.id,
      before: { banned: target.banned },
      after: { banned: true, reason, until: banExpires?.toISOString() ?? null },
    });
  });
}

export async function unbanUserCore(ctx: ManageCtx, input: { userId: string }): Promise<void> {
  await db.transaction(async (tx) => {
    const target = await loadTarget(tx, input.userId);
    assertCanManage(ctx, target.role);
    await tx.update(user).set({ banned: false, banReason: null, banExpires: null }).where(eq(user.id, target.id));
    await recordAudit(tx, {
      actor: ctx.actor,
      action: 'user.unbanned',
      entityType: 'user',
      entityId: target.id,
      before: { banned: target.banned, reason: target.banReason },
      after: { banned: false },
    });
  });
}

/** Removes someone from staff without deleting them, so their history stays attributable. */
export async function removeStaffCore(ctx: ManageCtx, input: { userId: string }): Promise<void> {
  await db.transaction(async (tx) => {
    const target = await loadTarget(tx, input.userId);
    if (!isStaff(target.role)) throw new GuardError('This person is not on the staff.');
    assertCanManage(ctx, target.role);
    if (target.id === ctx.staff.id) throw new GuardError("You can't remove yourself.");
    assertNotLastSuperAdmin({
      targetRole: target.role,
      targetBanned: target.banned,
      nextRole: null,
      nextBanned: true,
      activeSuperAdminCount: await activeSuperAdminCount(tx),
    });
    await tx
      .update(user)
      .set({ role: 'customer', banned: true, banReason: 'Removed from staff', banExpires: null })
      .where(eq(user.id, target.id));
    await signOutEverywhere(tx, target.id);
    await recordAudit(tx, {
      actor: ctx.actor,
      action: 'staff.removed',
      entityType: 'user',
      entityId: target.id,
      before: { role: target.role },
      after: { role: 'customer', banned: true },
    });
  });
}

/** For a lost phone: clears two-step verification so they can set it up again. Super Admin only. */
export async function resetTwoFactorCore(ctx: ManageCtx, input: { userId: string }): Promise<void> {
  if (ctx.staff.role !== 'super_admin') throw new ForbiddenError();
  await db.transaction(async (tx) => {
    const target = await loadTarget(tx, input.userId);
    await tx.delete(twoFactor).where(eq(twoFactor.userId, target.id));
    await tx.update(user).set({ twoFactorEnabled: false }).where(eq(user.id, target.id));
    await signOutEverywhere(tx, target.id);
    await recordAudit(tx, {
      actor: ctx.actor,
      action: 'user.2fa_reset',
      entityType: 'user',
      entityId: target.id,
      before: { twoFactorEnabled: target.twoFactorEnabled },
      after: { twoFactorEnabled: false },
    });
  });
}

/** Checks for impersonation: Super Admin only, customers only, never yourself. */
export async function assertCanImpersonate(ctx: ManageCtx, userId: string): Promise<void> {
  if (ctx.staff.role !== 'super_admin') throw new ForbiddenError();
  const [target] = await db
    .select({ role: user.role, banned: user.banned })
    .from(user)
    .where(and(eq(user.id, userId), ne(user.id, ctx.staff.id)));
  if (!target) throw new GuardError('That user no longer exists.');
  if (target.role !== 'customer') throw new GuardError('You can only view the store as a customer.');
  if (target.banned) throw new GuardError('Unban this customer before viewing the store as them.');
}
