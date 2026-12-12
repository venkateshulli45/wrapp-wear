import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { nextCookies } from 'better-auth/next-js';
import { admin, phoneNumber, twoFactor } from 'better-auth/plugins';
import { eq } from 'drizzle-orm';
import { ac, roles } from '@/lib/auth-access';
import { db } from '@/lib/db';
import * as schema from '@/lib/db/schema';
import { getSetting } from '@/lib/settings';
import { DEFAULT_SESSION_POLICY, type SessionPolicy, sessionExpiresAt } from '@/lib/sessions/policy';

async function loadSessionPolicy(): Promise<SessionPolicy> {
  return getSetting('security.sessions');
}

/**
 * Better Auth endpoints the app must not expose over HTTP. Its admin endpoints check only
 * Better Auth's own roles, bypassing lib/permissions.ts, the Super Admin guard and the
 * audit log, so staff management goes through the app's server actions instead (they call
 * auth.api in-process, which this list doesn't affect). Phone OTP stays off until an SMS
 * provider is connected; customers sign in with mobile + password.
 */
export const DISABLED_AUTH_PATHS = [
  '/admin/ban-user',
  '/admin/create-user',
  '/admin/get-user',
  '/admin/has-permission',
  '/admin/impersonate-user',
  '/admin/list-user-sessions',
  '/admin/list-users',
  '/admin/remove-user',
  '/admin/revoke-user-session',
  '/admin/revoke-user-sessions',
  '/admin/set-role',
  '/admin/set-user-password',
  '/admin/unban-user',
  '/admin/update-user',
  '/phone-number/send-otp',
  '/phone-number/verify',
  '/phone-number/request-password-reset',
  '/phone-number/reset-password',
];

export const auth = betterAuth({
  disabledPaths: DISABLED_AUTH_PATHS,
  database: drizzleAdapter(db, {
    provider: 'pg',
    schema,
  }),
  emailAndPassword: {
    enabled: true,
  },
  session: {
    // Each session keeps the expiry the hook below gives it (12 h for staff, 30 days for
    // customers by default); refreshing would stretch staff sessions to expiresIn.
    expiresIn: 60 * 60 * 24 * DEFAULT_SESSION_POLICY.customerLifetimeDays,
    disableSessionRefresh: true,
  },
  databaseHooks: {
    session: {
      create: {
        before: async (newSession) => {
          // Impersonation sessions keep the admin plugin's short expiry.
          if ((newSession as { impersonatedBy?: string | null }).impersonatedBy) return;

          const [owner] = await db
            .select({ role: schema.user.role })
            .from(schema.user)
            .where(eq(schema.user.id, newSession.userId));
          const policy = await loadSessionPolicy();
          const now = new Date();
          // The staff device limit is enforced in lib/authz.ts once two-step verification has
          // passed, so a password alone can't sign anyone's other devices out.
          return { data: { ...newSession, expiresAt: sessionExpiresAt(owner?.role, policy, now) } };
        },
        after: async (created) => {
          await db.update(schema.user).set({ lastLoginAt: new Date() }).where(eq(schema.user.id, created.userId));
        },
      },
    },
  },
  plugins: [
    admin({
      ac,
      roles,
      defaultRole: 'customer',
      adminRoles: ['super_admin', 'admin'],
      impersonationSessionDuration: 60 * 30,
    }),
    phoneNumber({
      // No SMS provider yet (spec: SMS later). Customers sign in with mobile + password.
      sendOTP: ({ phoneNumber: to, code }) => {
        if (process.env.NODE_ENV !== 'production') console.info(`[sms:noop] OTP for ${to}: ${code}`);
      },
    }),
    twoFactor({ issuer: 'Wrrap Wear' }),
    nextCookies(),
  ],
});

export type Session = typeof auth.$Infer.Session;
