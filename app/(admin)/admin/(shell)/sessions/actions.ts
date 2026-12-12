'use server';

import { runAction } from '@/lib/actions';
import { revokeAllForUserCore, revokeAllInScopeCore, revokeSessionCore } from '@/lib/sessions/manage';

// Any staff member may end their own sessions; the cores require sessions:manage
// (and a manageable role) for anyone else's.

export async function revokeSession(input: { sessionId: string }) {
  return runAction(undefined, (ctx) => revokeSessionCore(ctx, input));
}

export async function revokeAllForUser(input: { userId: string }) {
  return runAction(undefined, (ctx) => revokeAllForUserCore(ctx, input));
}

export async function revokeAllInScope(input: { scope: 'staff' | 'customers' }) {
  return runAction('sessions:manage', (ctx) => revokeAllInScopeCore(ctx, input));
}
