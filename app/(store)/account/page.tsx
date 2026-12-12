import type { Metadata } from 'next';
import { SignOutButton } from '@/components/auth/sign-out-button';
import { requireCustomer } from '@/lib/customer-auth';
import { formatMobile } from '@/lib/phone';

export const metadata: Metadata = { title: 'My account' };

export default async function AccountPage() {
  const customer = await requireCustomer('/account');
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="font-semibold text-2xl">Hello, {customer.name.split(' ')[0]}</h1>
          <p className="text-muted-foreground text-sm">{formatMobile(customer.phoneNumber) || customer.email}</p>
        </div>
        <SignOutButton />
      </div>
    </main>
  );
}
