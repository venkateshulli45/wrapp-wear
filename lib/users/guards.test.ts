import { describe, expect, it } from 'vitest';
import { assertNotLastSuperAdmin, GuardError } from './guards';

const base = { targetRole: 'super_admin', targetBanned: false, nextBanned: false, activeSuperAdminCount: 1 } as const;
const MESSAGE = 'There must always be at least one active Super Admin.';

describe('assertNotLastSuperAdmin', () => {
  it('blocks demoting the only Super Admin', () => {
    expect(() => assertNotLastSuperAdmin({ ...base, nextRole: 'admin' })).toThrow(GuardError);
    expect(() => assertNotLastSuperAdmin({ ...base, nextRole: 'admin' })).toThrow(MESSAGE);
  });

  it('blocks banning the only Super Admin', () => {
    expect(() => assertNotLastSuperAdmin({ ...base, nextRole: 'super_admin', nextBanned: true })).toThrow(MESSAGE);
  });

  it('blocks removing the only Super Admin', () => {
    expect(() => assertNotLastSuperAdmin({ ...base, nextRole: null })).toThrow(MESSAGE);
  });

  it('allows it when another Super Admin remains', () => {
    expect(() => assertNotLastSuperAdmin({ ...base, nextRole: 'admin', activeSuperAdminCount: 2 })).not.toThrow();
  });

  it('ignores targets who are not active Super Admins', () => {
    expect(() => assertNotLastSuperAdmin({ ...base, targetRole: 'admin', nextRole: 'support' })).not.toThrow();
    expect(() =>
      assertNotLastSuperAdmin({ ...base, targetBanned: true, nextRole: 'admin', activeSuperAdminCount: 0 }),
    ).not.toThrow();
  });

  it('allows no-op saves', () => {
    expect(() => assertNotLastSuperAdmin({ ...base, nextRole: 'super_admin' })).not.toThrow();
  });
});
