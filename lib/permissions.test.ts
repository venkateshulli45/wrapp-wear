import { describe, expect, it } from 'vitest';
import { can, canManageRole, isStaff, type Permission, PERMISSIONS, ROLES, type Role } from './permissions';

// Spec §1 matrix, written out literally so the implementation can't grade itself.
const SA = 'super_admin';
const A = 'admin';
const OM = 'order_manager';
const CM = 'catalog_manager';
const SU = 'support';
const EXPECTED: Record<Permission, Role[]> = {
  'dashboard:view': [SA, A, OM, CM, SU],
  'orders:view': [SA, A, OM, SU],
  'orders:update': [SA, A, OM],
  'returns:manage': [SA, A, OM],
  'refunds:issue': [SA, A],
  'catalog:manage': [SA, A, CM],
  'marketing:manage': [SA, A, CM],
  'customers:view': [SA, A, OM, SU],
  'customers:manage': [SA, A],
  'staff:manage': [SA, A],
  'sessions:manage': [SA, A],
  'settings:store': [SA, A],
  'settings:integrations': [SA],
  'settings:security': [SA],
  'audit:view': [SA, A],
  impersonate: [SA],
};

describe('can', () => {
  it('lists exactly the 16 spec permissions', () => {
    expect([...PERMISSIONS].sort()).toEqual(Object.keys(EXPECTED).sort());
  });

  for (const role of ROLES) {
    for (const permission of Object.keys(EXPECTED) as Permission[]) {
      const allowed = EXPECTED[permission].includes(role);
      it(`${role} ${allowed ? 'has' : 'lacks'} ${permission}`, () => {
        expect(can(role, permission)).toBe(allowed);
      });
    }
  }

  it('denies unknown or missing roles', () => {
    expect(can('hacker', 'orders:view')).toBe(false);
    expect(can(null, 'orders:view')).toBe(false);
    expect(can(undefined, 'dashboard:view')).toBe(false);
  });
});

describe('isStaff', () => {
  it('is true for every role except customer', () => {
    expect(ROLES.filter(isStaff)).toEqual([SA, A, OM, CM, SU]);
    expect(isStaff('customer')).toBe(false);
    expect(isStaff(null)).toBe(false);
    expect(isStaff('hacker')).toBe(false);
  });
});

describe('canManageRole', () => {
  it('blocks admins from managing admins and super admins', () => {
    expect(canManageRole('admin', 'admin')).toBe(false);
    expect(canManageRole('admin', 'super_admin')).toBe(false);
  });

  it('lets admins manage lower staff and customers', () => {
    expect(canManageRole('admin', 'support')).toBe(true);
    expect(canManageRole('admin', 'order_manager')).toBe(true);
    expect(canManageRole('admin', 'catalog_manager')).toBe(true);
    expect(canManageRole('admin', 'customer')).toBe(true);
  });

  it('lets super admins manage anyone', () => {
    expect(canManageRole('super_admin', 'super_admin')).toBe(true);
    expect(canManageRole('super_admin', 'customer')).toBe(true);
  });

  it('gives other roles no management rights', () => {
    expect(canManageRole('order_manager', 'customer')).toBe(false);
    expect(canManageRole('support', 'customer')).toBe(false);
    expect(canManageRole('customer', 'customer')).toBe(false);
  });
});
