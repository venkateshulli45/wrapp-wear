import 'server-only';
import { redirect } from 'next/navigation';
import { ForbiddenError } from '@/lib/errors';
import { getSession } from '@/lib/session';

export type CustomerUser = { id: string; name: string; email: string; phoneNumber: string | null; role: string };

/** The signed-in shopper (staff can shop too), or null. Banned accounts count as signed out. */
export async function getCustomer(): Promise<CustomerUser | null> {
  const current = await getSession();
  const user = current?.user;
  if (!user || user.banned) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phoneNumber: user.phoneNumber ?? null,
    role: user.role ?? 'customer',
  };
}

/** For store pages that need an account: sends signed-out visitors to /login and back. */
export async function requireCustomer(next: string): Promise<CustomerUser> {
  const customer = await getCustomer();
  if (!customer) redirect(`/login?next=${encodeURIComponent(next)}`);
  return customer;
}

/** For store server actions: throws instead of redirecting. */
export async function authorizeCustomer(): Promise<CustomerUser> {
  const customer = await getCustomer();
  if (!customer) throw new ForbiddenError('Sign in to continue.');
  return customer;
}
