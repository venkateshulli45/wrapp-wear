import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { TwoFactorSetup } from '@/components/admin/auth/two-factor-setup';
import { getStaffAllowingMissing2fa } from '@/lib/authz';

export const metadata: Metadata = { title: 'Set up two-step verification' };

export default async function TwoFactorSetupPage() {
  const staff = await getStaffAllowingMissing2fa();
  if (!staff) redirect('/admin/login');
  if (staff.twoFactorEnabled) redirect('/admin/account/security');

  return (
    <>
      <h1 className="font-semibold text-2xl tracking-tight">Set up two-step verification</h1>
      <p className="mt-1 mb-6 text-muted-foreground text-sm">
        Staff accounts need a code from an authenticator app (Google Authenticator, Microsoft Authenticator or similar)
        as well as a password.
      </p>
      <TwoFactorSetup />
    </>
  );
}
