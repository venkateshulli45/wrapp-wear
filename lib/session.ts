import 'server-only';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { auth } from '@/lib/auth';

/** Current session (or null). Cached per request. */
export const getSession = cache(async () => auth.api.getSession({ headers: await headers() }));

/** Returns the signed-in user, or redirects to /login. Use in protected server components/actions. */
export async function requireUser() {
  const session = await getSession();
  if (!session) redirect('/login');
  return session.user;
}
