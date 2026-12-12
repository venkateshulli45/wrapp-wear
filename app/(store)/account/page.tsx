import { ChevronRight, Heart, MapPin, Package } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { SignOutButton } from '@/components/auth/sign-out-button';
import { requireCustomer } from '@/lib/customer-auth';
import { formatMobile } from '@/lib/phone';

export const metadata: Metadata = { title: 'My account' };

const LINKS = [
  { href: '/account/orders', label: 'My orders', note: 'Track, cancel or check past orders', icon: Package },
  { href: '/account/addresses', label: 'Saved addresses', note: 'Where we deliver your orders', icon: MapPin },
  { href: '/wishlist', label: 'Wishlist', note: 'Products you saved for later', icon: Heart },
];

export default async function AccountPage() {
  const customer = await requireCustomer('/account');
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <div className="mb-6 flex items-center justify-between gap-4">
        <div>
          <h1 className="font-semibold text-2xl">Hello, {customer.name.split(' ')[0]}</h1>
          <p className="text-muted-foreground text-sm">{formatMobile(customer.phoneNumber) || customer.email}</p>
        </div>
        <SignOutButton />
      </div>
      <ul className="divide-y rounded-xl border">
        {LINKS.map((link) => (
          <li key={link.href}>
            <Link href={link.href} className="flex items-center gap-4 p-4 hover:bg-muted/50">
              <link.icon className="size-5 text-primary" aria-hidden />
              <span className="flex-1">
                <span className="block font-medium">{link.label}</span>
                <span className="block text-muted-foreground text-sm">{link.note}</span>
              </span>
              <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
