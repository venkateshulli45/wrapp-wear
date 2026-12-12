/**
 * Roles and permissions for Wrrap Wear (spec §1).
 * This file is the single source of truth for authorization. It has no server-only
 * imports so client components can use it to hide UI; the server always re-checks
 * with lib/authz.ts.
 */

export const ROLES = ['super_admin', 'admin', 'order_manager', 'catalog_manager', 'support', 'customer'] as const;
export type Role = (typeof ROLES)[number];

export const STAFF_ROLES = ['super_admin', 'admin', 'order_manager', 'catalog_manager', 'support'] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  super_admin: 'Super Admin',
  admin: 'Admin',
  order_manager: 'Order Manager',
  catalog_manager: 'Catalog Manager',
  support: 'Support',
  customer: 'Customer',
};

export const PERMISSIONS = [
  'dashboard:view',
  'orders:view',
  'orders:update',
  'returns:manage',
  'refunds:issue',
  'catalog:manage',
  'marketing:manage',
  'customers:view',
  'customers:manage',
  'staff:manage',
  'sessions:manage',
  'settings:store',
  'settings:integrations',
  'settings:security',
  'audit:view',
  'impersonate',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

export const PERMISSION_LABELS: Record<Permission, string> = {
  'dashboard:view': 'View the admin overview',
  'orders:view': 'View orders',
  'orders:update': 'Pack, ship, cancel and annotate orders',
  'returns:manage': 'Manage returns',
  'refunds:issue': 'Issue refunds',
  'catalog:manage': 'Manage products, sizes, stock and images',
  'marketing:manage': 'Manage coupons, banners and pages',
  'customers:view': 'View customers and their mobile numbers',
  'customers:manage': 'Ban customers and sign them out',
  'staff:manage': 'Invite staff and change their roles',
  'sessions:manage': 'See and revoke anyone’s sessions',
  'settings:store': 'Change store settings',
  'settings:integrations': 'Change external app keys',
  'settings:security': 'Change session and 2FA policy',
  'audit:view': 'View the audit log',
  impersonate: 'Sign in as a customer',
};

const MANAGERS: readonly Permission[] = [
  'dashboard:view',
  'orders:view',
  'orders:update',
  'returns:manage',
  'refunds:issue',
  'catalog:manage',
  'marketing:manage',
  'customers:view',
  'customers:manage',
  'staff:manage',
  'sessions:manage',
  'settings:store',
  'audit:view',
];

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  super_admin: PERMISSIONS,
  admin: MANAGERS,
  order_manager: ['dashboard:view', 'orders:view', 'orders:update', 'returns:manage', 'customers:view'],
  catalog_manager: ['dashboard:view', 'catalog:manage', 'marketing:manage'],
  support: ['dashboard:view', 'orders:view', 'customers:view'],
  // Customers' "own only" rights are ownership checks in the storefront, not admin permissions.
  customer: [],
};

export function isRole(value: unknown): value is Role {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value);
}

export function isStaff(role: string | null | undefined): boolean {
  return isRole(role) && role !== 'customer';
}

export function can(role: string | null | undefined, permission: Permission): boolean {
  return isRole(role) && ROLE_PERMISSIONS[role].includes(permission);
}

/** Admins may manage only roles below them; Super Admins may manage anyone. */
export function canManageRole(actorRole: Role, targetRole: Role): boolean {
  if (actorRole === 'super_admin') return true;
  if (actorRole === 'admin') return targetRole !== 'admin' && targetRole !== 'super_admin';
  return false;
}

/** Roles the actor may assign to someone (used to build role pickers). */
export function assignableRoles(actorRole: Role): Role[] {
  return ROLES.filter((role) => canManageRole(actorRole, role));
}
