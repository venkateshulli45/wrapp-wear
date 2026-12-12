import { can, isStaff, type Permission } from '@/lib/permissions';
import { isIdleExpired, isLifetimeExpired, type SessionPolicy, shouldTouchSession } from '@/lib/sessions/policy';

export type StaffAccessOutcome =
  | 'ok'
  | 'signed_out'
  | 'not_staff'
  | 'banned'
  | 'expired'
  | 'idle'
  | 'needs_2fa'
  | 'forbidden';

/**
 * Pure decision behind requireStaff()/authorizeAction(): who may use the admin area
 * right now. Order matters: identity, then session freshness, then 2FA, then permission.
 */
export function evaluateStaffAccess(input: {
  user: {
    role: string | null | undefined;
    banned: boolean | null | undefined;
    twoFactorEnabled: boolean | null | undefined;
  } | null;
  session: { createdAt: Date; updatedAt: Date } | null;
  policy: SessionPolicy;
  require2fa: boolean;
  now: Date;
  permission?: Permission;
}): { outcome: StaffAccessOutcome; touch: boolean } {
  const { user, session, policy, now } = input;
  const deny = (outcome: StaffAccessOutcome) => ({ outcome, touch: false });

  if (!user || !session) return deny('signed_out');
  if (!isStaff(user.role)) return deny('not_staff');
  if (user.banned) return deny('banned');
  if (isLifetimeExpired(user.role, session.createdAt, now, policy)) return deny('expired');
  if (isIdleExpired(session.updatedAt, now, policy.staffIdleMinutes)) return deny('idle');
  if (input.require2fa && !user.twoFactorEnabled) return deny('needs_2fa');
  if (input.permission && !can(user.role, input.permission)) return deny('forbidden');
  return { outcome: 'ok', touch: shouldTouchSession(session.updatedAt, now) };
}
