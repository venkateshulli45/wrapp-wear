import { adminClient, phoneNumberClient, twoFactorClient } from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';
import { ac, roles } from '@/lib/auth-access';

/**
 * Runs in the browser, so only NEXT_PUBLIC_* vars are available here.
 * When unset, Better Auth uses the current origin, which is right when the
 * auth API is served by this same Next.js app.
 */
export const authClient = createAuthClient({
  baseURL: process.env.NEXT_PUBLIC_APP_URL || undefined,
  plugins: [
    adminClient({ ac, roles }),
    phoneNumberClient(),
    twoFactorClient({
      onTwoFactorRedirect: () => {
        window.location.href = `/admin/two-factor${window.location.search}`;
      },
    }),
  ],
});

export const { signIn, signUp, signOut, useSession, admin, twoFactor } = authClient;
