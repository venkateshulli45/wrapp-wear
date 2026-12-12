'use server';

import { headers } from 'next/headers';
import { runAction } from '@/lib/actions';
import { recordAudit } from '@/lib/audit';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import {
  assertCanImpersonate,
  banUserCore,
  changeRoleCore,
  inviteStaffCore,
  removeStaffCore,
  resetTwoFactorCore,
  revokeInviteCore,
  unbanUserCore,
} from '@/lib/users/manage';

export async function inviteStaff(input: { email: string; role: string }) {
  return runAction('staff:manage', (ctx) => inviteStaffCore(ctx, input));
}

export async function revokeInvite(input: { id: string }) {
  return runAction('staff:manage', (ctx) => revokeInviteCore(ctx, input));
}

export async function changeRole(input: { userId: string; role: string }) {
  return runAction('staff:manage', (ctx) => changeRoleCore(ctx, input));
}

export async function banUser(input: { userId: string; reason: string; expiresInDays?: number | null }) {
  return runAction('customers:manage', (ctx) => banUserCore(ctx, input));
}

export async function unbanUser(input: { userId: string }) {
  return runAction('customers:manage', (ctx) => unbanUserCore(ctx, input));
}

export async function removeStaff(input: { userId: string }) {
  return runAction('staff:manage', (ctx) => removeStaffCore(ctx, input));
}

export async function resetTwoFactor(input: { userId: string }) {
  return runAction('staff:manage', (ctx) => resetTwoFactorCore(ctx, input));
}

/** Switches this browser to the customer's account for 30 minutes; the store shows a banner to stop. */
export async function impersonate(input: { userId: string }) {
  return runAction('impersonate', async (ctx) => {
    await assertCanImpersonate(ctx, input.userId);
    await recordAudit(db, {
      actor: ctx.actor,
      action: 'user.impersonated',
      entityType: 'user',
      entityId: input.userId,
    });
    await auth.api.impersonateUser({ body: { userId: input.userId }, headers: await headers() });
  });
}
