import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { AuthCard } from '@/components/store/auth/auth-card';
import { StoreSignUpForm } from '@/components/store/auth/store-auth-forms';
import { getCustomer } from '@/lib/customer-auth';

export const metadata: Metadata = { title: 'Create an account' };

export default async function SignUpPage() {
  if (await getCustomer()) redirect('/account');
  return (
    <AuthCard title="Create your account" subtitle="Sign up with your mobile number to order and track deliveries.">
      <Suspense>
        <StoreSignUpForm />
      </Suspense>
    </AuthCard>
  );
}
