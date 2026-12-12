'use client';

import { CircleUserRound } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { signOut } from '@/lib/auth-client';
import { INFO_LINKS, SHOP_LINKS } from './info-links';

export function ProfileMenu({ signedIn, name }: { signedIn: boolean; name: string | null }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button
          type="button"
          aria-label="Account and help"
          className="flex items-center gap-1.5 rounded-full p-2 hover:bg-muted"
        >
          <CircleUserRound className="size-5" />
          <span className="hidden max-w-28 truncate text-sm md:inline">
            {signedIn && name ? name.split(' ')[0] : 'Sign in'}
          </span>
        </button>
      </SheetTrigger>
      <SheetContent side="right" className="store-theme w-80 gap-0 overflow-y-auto p-0">
        <SheetHeader className="border-b bg-primary p-5 text-primary-foreground">
          <SheetTitle className="text-primary-foreground">
            {signedIn && name ? `Hello, ${name.split(' ')[0]}` : 'Welcome to Wrrap Wear'}
          </SheetTitle>
          {signedIn ? null : (
            <div className="mt-3 flex gap-2">
              <Link
                href="/login"
                onClick={close}
                className="rounded-md bg-white px-3 py-1.5 font-medium text-primary text-sm"
              >
                Sign in
              </Link>
              <Link
                href="/sign-up"
                onClick={close}
                className="rounded-md border border-white/60 px-3 py-1.5 text-sm text-white"
              >
                Create account
              </Link>
            </div>
          )}
        </SheetHeader>
        <nav aria-label="Account and help" className="grid py-2">
          {signedIn ? (
            <MenuGroup title="My account">
              <MenuLink href="/account/orders" onClick={close}>
                My orders
              </MenuLink>
              <MenuLink href="/wishlist" onClick={close}>
                Wishlist
              </MenuLink>
              <MenuLink href="/account/addresses" onClick={close}>
                Saved addresses
              </MenuLink>
            </MenuGroup>
          ) : null}
          <MenuGroup title="Shop">
            {SHOP_LINKS.map((link) => (
              <MenuLink key={link.href} href={link.href} onClick={close}>
                {link.label}
              </MenuLink>
            ))}
          </MenuGroup>
          <MenuGroup title="Help">
            {INFO_LINKS.map((link) => (
              <MenuLink key={link.href} href={link.href} onClick={close}>
                {link.label}
              </MenuLink>
            ))}
          </MenuGroup>
          {signedIn ? (
            <button
              type="button"
              className="mx-5 mt-2 rounded-md border py-2 text-sm hover:bg-muted"
              onClick={async () => {
                await signOut();
                close();
                router.push('/');
                router.refresh();
              }}
            >
              Sign out
            </button>
          ) : null}
        </nav>
      </SheetContent>
    </Sheet>
  );
}

function MenuGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="border-b py-2 last:border-b-0">
      <p className="px-5 pb-1 font-medium text-muted-foreground text-xs">{title}</p>
      {children}
    </div>
  );
}

function MenuLink({ href, onClick, children }: { href: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <Link href={href} onClick={onClick} className="block px-5 py-2 text-sm hover:bg-muted">
      {children}
    </Link>
  );
}
