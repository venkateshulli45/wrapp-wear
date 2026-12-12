import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { AdminLoginForm } from '@/components/admin/auth/admin-login-form';
import { getStaffAllowingMissing2fa } from '@/lib/authz';

export const metadata: Metadata = { title: 'Admin sign in' };

const REASONS: Record<string, string> = {
  idle: 'You were signed out after a period of inactivity.',
  expired: 'Your session reached its time limit. Sign in again to continue.',
  invited: 'Your account is ready. Sign in with the password you just chose.',
};

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string; next?: string }>;
}) {
  if (await getStaffAllowingMissing2fa()) redirect('/admin');
  const { reason } = await searchParams;

  return (
    <>
      <h1 className="font-semibold text-2xl tracking-tight">Sign in</h1>
      <p className="mt-1 mb-6 text-muted-foreground text-sm">Use your staff email and password.</p>
      {reason && REASONS[reason] ? (
        <p role="status" className="mb-4 rounded-md bg-[var(--info-soft)] px-3 py-2 text-[var(--info)] text-sm">
          {REASONS[reason]}
        </p>
      ) : null}
      <Suspense>
        <AdminLoginForm />
      </Suspense>
    </>
  );
}
