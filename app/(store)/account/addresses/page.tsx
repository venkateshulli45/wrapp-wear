import type { Metadata } from 'next';
import Link from 'next/link';
import { AddressBook } from '@/components/store/address-book';
import { listAddresses } from '@/lib/addresses/core';
import { requireCustomer } from '@/lib/customer-auth';

export const metadata: Metadata = { title: 'Saved addresses' };

export default async function AddressesPage() {
  const customer = await requireCustomer('/account/addresses');
  const addresses = await listAddresses(customer.id);
  return (
    <main className="mx-auto max-w-2xl px-4 py-6">
      <p className="mb-1 text-sm">
        <Link href="/account" className="text-muted-foreground hover:text-foreground">
          My account
        </Link>
      </p>
      <h1 className="mb-1 font-semibold text-2xl">Saved addresses</h1>
      <p className="mb-5 text-muted-foreground text-sm">
        We deliver across Visakhapatnam, Vizianagaram, Srikakulam, East Godavari and West Godavari.
      </p>
      <AddressBook addresses={addresses} customer={customer} />
    </main>
  );
}
