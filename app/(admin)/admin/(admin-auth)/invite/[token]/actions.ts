'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { toActionError } from '@/lib/actions';
import type { ActionResult } from '@/lib/action-result';
import { auth } from '@/lib/auth';
import { acceptInviteCore } from '@/lib/users/manage';

export async function acceptInvite(input: { token: string; name: string; password: string }): Promise<ActionResult> {
  let email: string;
  try {
    ({ email } = await acceptInviteCore(input));
  } catch (error) {
    return { ok: false, error: toActionError(error) };
  }
  try {
    await auth.api.signInEmail({ body: { email, password: input.password }, headers: await headers() });
  } catch {
    redirect('/admin/login?reason=invited');
  }
  redirect('/admin');
}
