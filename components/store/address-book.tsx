'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { deleteAddress } from '@/app/(store)/account/addresses/actions';
import { AddressForm, type AddressFormValue, AddressSummary, emptyAddress } from '@/components/store/address-form';
import type { SavedAddress } from '@/lib/addresses/core';
import { formatMobile } from '@/lib/phone';

export function AddressBook({
  addresses,
  customer,
}: {
  addresses: SavedAddress[];
  customer: { name: string; phoneNumber: string | null };
}) {
  const router = useRouter();
  const [editing, setEditing] = useState<AddressFormValue | null>(
    addresses.length === 0 ? emptyAddress(customer) : null,
  );
  const [pending, startTransition] = useTransition();

  const done = () => {
    setEditing(null);
    router.refresh();
  };

  return (
    <div className="grid gap-4">
      {addresses.map((saved) => (
        <div key={saved.id} className="rounded-xl border p-4">
          <div className="flex items-start justify-between gap-3">
            <AddressSummary value={saved} />
            {saved.isDefault ? (
              <span className="shrink-0 rounded bg-accent px-2 py-0.5 text-accent-foreground text-xs">Default</span>
            ) : null}
          </div>
          <div className="mt-3 flex gap-4 text-sm">
            <button
              type="button"
              className="font-medium text-primary hover:underline"
              onClick={() =>
                setEditing({
                  id: saved.id,
                  fullName: saved.fullName,
                  phone: formatMobile(saved.phone),
                  line1: saved.line1,
                  line2: saved.line2 ?? '',
                  landmark: saved.landmark ?? '',
                  city: saved.city,
                  pincode: saved.pincode,
                  isDefault: saved.isDefault,
                })
              }
            >
              Edit
            </button>
            <button
              type="button"
              disabled={pending}
              className="text-muted-foreground hover:text-destructive"
              onClick={() =>
                startTransition(async () => {
                  const result = await deleteAddress({ id: saved.id });
                  if (!result.ok) return void toast.error(result.error);
                  toast.success('Address removed');
                  router.refresh();
                })
              }
            >
              Remove
            </button>
          </div>
        </div>
      ))}
      {editing ? (
        <div className="rounded-xl border p-4">
          <h2 className="mb-3 font-medium">{editing.id ? 'Edit address' : 'New address'}</h2>
          <AddressForm
            key={editing.id ?? 'new'}
            initial={editing}
            onSaved={done}
            onCancel={addresses.length > 0 ? () => setEditing(null) : undefined}
          />
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setEditing(emptyAddress(customer))}
          className="rounded-xl border border-dashed p-4 font-medium text-primary text-sm hover:bg-muted/50"
        >
          Add a new address
        </button>
      )}
    </div>
  );
}
