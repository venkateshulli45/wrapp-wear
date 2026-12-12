'use client';

import { LogOut, Menu, Search, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { AdminNavLinks } from '@/components/admin/admin-sidebar';
import { AdminBrand } from '@/components/admin/brand';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { signOut } from '@/lib/auth-client';
import { can, ROLE_LABELS, type Role } from '@/lib/permissions';

export function AdminTopbar({ name, email, role }: { name: string; email: string; role: Role }) {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const initials = name
    .split(/\s+/)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  async function handleSignOut() {
    await signOut();
    router.push('/admin/login');
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b bg-card/95 px-4 backdrop-blur lg:px-6">
      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetTrigger asChild>
          <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open menu">
            <Menu className="size-5" />
          </Button>
        </SheetTrigger>
        <SheetContent side="left" className="admin-theme w-64 border-sidebar-border bg-sidebar p-3">
          <SheetHeader className="px-3">
            <SheetTitle>
              <AdminBrand inverted />
            </SheetTitle>
          </SheetHeader>
          <AdminNavLinks role={role} onNavigate={() => setMenuOpen(false)} />
        </SheetContent>
      </Sheet>

      {can(role, 'orders:view') ? (
        <form action="/admin/orders" className="relative w-full max-w-md" role="search">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            name="q"
            type="search"
            placeholder="Order number, mobile or AWB"
            aria-label="Search orders"
            className="h-9 bg-background pl-9"
          />
          <input type="hidden" name="group" value="all" />
        </form>
      ) : (
        <div className="flex-1" />
      )}

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" className="ml-auto h-9 gap-2 px-2">
            <span className="flex size-7 items-center justify-center rounded-full bg-primary font-medium text-primary-foreground text-xs">
              {initials}
            </span>
            <span className="hidden text-left text-sm leading-tight sm:block">
              <span className="block font-medium">{name}</span>
              <span className="block text-muted-foreground text-xs">{ROLE_LABELS[role]}</span>
            </span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="admin-theme w-56">
          <DropdownMenuLabel className="font-normal">
            <span className="block font-medium">{name}</span>
            <span className="block truncate text-muted-foreground text-xs">{email}</span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link href="/admin/account/security">
              <ShieldCheck className="size-4" />
              Sign-in security
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={handleSignOut}>
            <LogOut className="size-4" />
            Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}
