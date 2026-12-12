import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { nextCookies } from 'better-auth/next-js';
import { admin, phoneNumber, twoFactor } from 'better-auth/plugins';
import { and, eq, gt, inArray } from 'drizzle-orm';
import { ac, roles } from '@/lib/auth-access';
import { db } from '@/lib/db';
import * as schema from '@/lib/db/schema';
import { isStaff } from '@/lib/permissions';
import { getSetting } from '@/lib/settings';
import { DEFAULT_SESSION_POLICY, type SessionPolicy, sessionExpiresAt, sessionsToEvict } from '@/lib/sessions/policy';

async function loadSessionPolicy(): Promise<SessionPolicy> {
  return getSetting('security.sessions');
}

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: 'pg',
    schema,
  }),
  emailAndPassword: {
    enabled: true,
  },
  session: {
    // Customer lifetime; staff sessions are shortened by the hook below and
    // enforced again (lifetime + idle) by requireStaff() in lib/authz.ts.
    expiresIn: 60 * 60 * 24 * DEFAULT_SESSION_POLICY.customerLifetimeDays,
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

          if (isStaff(owner?.role)) {
            const active = await db
              .select({ id: schema.session.id, createdAt: schema.session.createdAt })
              .from(schema.session)
              .where(and(eq(schema.session.userId, newSession.userId), gt(schema.session.expiresAt, now)));
            const evict = sessionsToEvict(active, policy.maxStaffSessions);
            if (evict.length > 0) await db.delete(schema.session).where(inArray(schema.session.id, evict));
          }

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
