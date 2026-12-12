import type { Metadata } from 'next';
import { Suspense } from 'react';
import { TwoFactorVerifyForm } from '@/components/admin/auth/two-factor-verify-form';

export const metadata: Metadata = { title: 'Two-step verification' };

export default function TwoFactorPage() {
  return (
    <>
      <h1 className="font-semibold text-2xl tracking-tight">Two-step verification</h1>
      <p className="mt-1 mb-6 text-muted-foreground text-sm">Enter the 6-digit code from your authenticator app.</p>
      <Suspense>
        <TwoFactorVerifyForm />
      </Suspense>
    </>
  );
}
