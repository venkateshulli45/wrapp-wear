import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { AuthCard } from '@/components/store/auth/auth-card';
import { StoreSignInForm } from '@/components/store/auth/store-auth-forms';
import { getCustomer } from '@/lib/customer-auth';
import { safeRedirect } from '@/lib/redirect';

export const metadata: Metadata = { title: 'Sign in' };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  if (await getCustomer()) redirect(safeRedirect(next, '/account'));
  return (
    <AuthCard title="Sign in" subtitle="Use your mobile number and password.">
      <Suspense>
        <StoreSignInForm />
      </Suspense>
    </AuthCard>
  );
}
