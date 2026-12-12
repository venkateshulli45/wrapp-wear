'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AdminBrand } from '@/components/admin/brand';
import { activeNavHref, navFor } from '@/components/admin/nav';
import type { Role } from '@/lib/permissions';
import { cn } from '@/lib/utils';

export function AdminNavLinks({ role, onNavigate }: { role: Role; onNavigate?: () => void }) {
  const pathname = usePathname();
  const active = activeNavHref(pathname);

  return (
    <nav aria-label="Admin" className="flex flex-col gap-0.5">
      {navFor(role).map((item) => {
        const isActive = item.href === active;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={isActive ? 'page' : undefined}
            className={cn(
              'flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring',
              isActive
                ? 'bg-sidebar-accent font-medium text-sidebar-accent-foreground'
                : 'text-sidebar-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground',
            )}
          >
            <item.icon className={cn('size-4', isActive && 'text-sidebar-primary')} aria-hidden />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function AdminSidebar({ role }: { role: Role }) {
  return (
    <aside className="hidden w-60 shrink-0 flex-col border-sidebar-border border-r bg-sidebar px-3 py-5 lg:flex">
      <Link href="/admin" className="mb-6 px-3">
        <AdminBrand inverted />
      </Link>
      <AdminNavLinks role={role} />
      <div className="mt-auto px-3 text-sidebar-foreground/70 text-xs">
        <Link href="/" className="hover:text-sidebar-accent-foreground">
          View the store
        </Link>
      </div>
    </aside>
  );
}
