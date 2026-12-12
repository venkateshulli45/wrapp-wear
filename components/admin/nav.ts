import {
  History,
  LayoutDashboard,
  type LucideIcon,
  MonitorSmartphone,
  Package,
  Settings,
  Shirt,
  Users,
} from 'lucide-react';
import { can, type Permission, type Role } from '@/lib/permissions';

export type AdminNavItem = { href: string; label: string; icon: LucideIcon; permission: Permission };

export const ADMIN_NAV: AdminNavItem[] = [
  { href: '/admin', label: 'Overview', icon: LayoutDashboard, permission: 'dashboard:view' },
  { href: '/admin/orders', label: 'Orders', icon: Package, permission: 'orders:view' },
  { href: '/admin/products', label: 'Products', icon: Shirt, permission: 'catalog:manage' },
  { href: '/admin/users', label: 'Users', icon: Users, permission: 'customers:view' },
  { href: '/admin/sessions', label: 'Sessions', icon: MonitorSmartphone, permission: 'sessions:manage' },
  { href: '/admin/settings', label: 'Settings', icon: Settings, permission: 'settings:store' },
  { href: '/admin/audit-log', label: 'Audit log', icon: History, permission: 'audit:view' },
];

export function navFor(role: Role): AdminNavItem[] {
  return ADMIN_NAV.filter((item) => can(role, item.permission));
}

/** The nav item a pathname belongs to (longest matching prefix). */
export function activeNavHref(pathname: string): string | undefined {
  return ADMIN_NAV.map((item) => item.href)
    .filter((href) => pathname === href || pathname.startsWith(`${href}/`))
    .sort((a, b) => b.length - a.length)[0];
}
