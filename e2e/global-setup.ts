import { execFileSync } from 'node:child_process';
import postgres from 'postgres';
import { E2E_BASE_URL, e2eDatabaseUrl } from './e2e-env';

export const E2E_OWNER = {
  email: 'e2e-owner@example.com',
  name: 'E2E Owner',
  password: process.env.ADMIN_PASSWORD ?? 'E2E-Owner-Password-1',
};

/** Pages the tests open. `next dev` compiles each on first visit; doing it here, one at a time, keeps the parallel tests from timing out. */
const WARM_UP = [
  '/',
  '/login',
  '/sign-up',
  '/products',
  '/cart',
  '/checkout',
  '/track',
  '/account/orders',
  '/admin/login',
  '/admin',
  '/admin/products/new',
  '/admin/orders',
  '/admin/users',
  '/admin/settings',
  '/admin/sessions',
  '/admin/audit-log',
];

/** Makes sure the e2e Super Admin exists in the e2e database (create, or promote if a previous run made it), then warms up the pages. */
export default async function globalSetup() {
  const env = { ...process.env, DATABASE_URL: e2eDatabaseUrl(), ADMIN_PASSWORD: E2E_OWNER.password };
  const run = (extra: string[]) =>
    execFileSync(
      process.execPath,
      ['--import', 'tsx', 'scripts/create-admin.ts', '--email', E2E_OWNER.email, ...extra],
      { env, stdio: 'pipe' },
    );
  try {
    run(['--name', E2E_OWNER.name]);
  } catch {
    run(['--promote']);
  }
  // Staff may be signed in on at most 3 devices; sessions left by earlier runs would use those up.
  const sql = postgres(e2eDatabaseUrl(), { max: 1, onnotice: () => {} });
  try {
    await sql`DELETE FROM session WHERE user_id IN (SELECT id FROM "user" WHERE email LIKE 'e2e-%@example.com')`;
  } finally {
    await sql.end({ timeout: 5 });
  }

  if (process.env.CI) return; // CI runs the production build: nothing to compile.
  for (const path of WARM_UP) {
    await fetch(`${E2E_BASE_URL}${path}`, { signal: AbortSignal.timeout(120_000) }).catch(() => undefined);
  }
}
