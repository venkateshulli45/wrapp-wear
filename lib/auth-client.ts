import { createAuthClient } from 'better-auth/react';

/**
 * Runs in the browser, so only NEXT_PUBLIC_* vars are available here.
 * When unset, Better Auth uses the current origin, which is right when the
 * auth API is served by this same Next.js app.
 */
export const authClient = createAuthClient({
  baseURL: process.env.NEXT_PUBLIC_APP_URL || undefined,
});

export const { signIn, signUp, signOut, useSession } = authClient;
