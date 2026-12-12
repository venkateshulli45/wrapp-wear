'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { admin, useSession } from '@/lib/auth-client';

/** Shown across the store while a Super Admin is viewing it as a customer. */
export function ImpersonationBanner() {
  const router = useRouter();
  const { data } = useSession();
  const [pending, setPending] = useState(false);
  const impersonatedBy = (data?.session as { impersonatedBy?: string | null } | undefined)?.impersonatedBy;
  if (!impersonatedBy) return null;

  return (
    <div
      role="status"
      className="sticky top-0 z-50 flex items-center justify-center gap-3 bg-amber-100 px-4 py-2 text-amber-950 text-sm"
    >
      <span>You’re viewing the store as {data?.user.name}.</span>
      <button
        type="button"
        disabled={pending}
        className="rounded-md bg-amber-950 px-3 py-1 font-medium text-amber-50 disabled:opacity-60"
        onClick={async () => {
          setPending(true);
          await admin.stopImpersonating();
          router.push('/admin/users');
          router.refresh();
        }}
      >
        Back to admin
      </button>
    </div>
  );
}
