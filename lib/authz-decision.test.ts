import { describe, expect, it } from 'vitest';
import { evaluateStaffAccess } from './authz-decision';
import { DEFAULT_SESSION_POLICY } from './sessions/policy';

const now = new Date('2026-12-12T10:00:00Z');
const minutesAgo = (m: number) => new Date(now.getTime() - m * 60_000);
const staff = { role: 'order_manager', banned: false, twoFactorEnabled: false };
const fresh = { createdAt: minutesAgo(30), updatedAt: minutesAgo(1) };
const base = { policy: DEFAULT_SESSION_POLICY, require2fa: false, now };

describe('evaluateStaffAccess', () => {
  it('lets active staff in', () => {
    expect(evaluateStaffAccess({ ...base, user: staff, session: fresh })).toEqual({ outcome: 'ok', touch: false });
  });

  it('asks to touch sessions idle for more than 5 minutes', () => {
    const session = { createdAt: minutesAgo(30), updatedAt: minutesAgo(6) };
    expect(evaluateStaffAccess({ ...base, user: staff, session })).toEqual({ outcome: 'ok', touch: true });
  });

  it('signs out when there is no session', () => {
    expect(evaluateStaffAccess({ ...base, user: null, session: null }).outcome).toBe('signed_out');
  });

  it('refuses customers and unknown roles', () => {
    expect(evaluateStaffAccess({ ...base, user: { ...staff, role: 'customer' }, session: fresh }).outcome).toBe(
      'not_staff',
    );
    expect(evaluateStaffAccess({ ...base, user: { ...staff, role: 'root' }, session: fresh }).outcome).toBe(
      'not_staff',
    );
  });

  it('refuses banned staff', () => {
    expect(evaluateStaffAccess({ ...base, user: { ...staff, banned: true }, session: fresh }).outcome).toBe('banned');
  });

  it('ends idle sessions', () => {
    const session = { createdAt: minutesAgo(120), updatedAt: minutesAgo(61) };
    expect(evaluateStaffAccess({ ...base, user: staff, session }).outcome).toBe('idle');
  });

  it('ends sessions past the staff lifetime even if active', () => {
    const session = { createdAt: minutesAgo(12 * 60 + 1), updatedAt: minutesAgo(1) };
    expect(evaluateStaffAccess({ ...base, user: staff, session }).outcome).toBe('expired');
  });

  it('sends staff without 2FA to setup when 2FA is required', () => {
    expect(evaluateStaffAccess({ ...base, require2fa: true, user: staff, session: fresh }).outcome).toBe('needs_2fa');
    expect(
      evaluateStaffAccess({ ...base, require2fa: true, user: { ...staff, twoFactorEnabled: true }, session: fresh })
        .outcome,
    ).toBe('ok');
  });

  it('checks the permission last', () => {
    expect(evaluateStaffAccess({ ...base, user: staff, session: fresh, permission: 'settings:store' }).outcome).toBe(
      'forbidden',
    );
    expect(evaluateStaffAccess({ ...base, user: staff, session: fresh, permission: 'orders:update' }).outcome).toBe(
      'ok',
    );
  });
});
