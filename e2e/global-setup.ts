import { execFileSync } from 'node:child_process';

export const E2E_OWNER = {
  email: 'e2e-owner@example.com',
  name: 'E2E Owner',
  password: process.env.ADMIN_PASSWORD ?? 'E2E-Owner-Password-1',
};

/** Makes sure the e2e Super Admin exists (create, or promote if a previous run made it). */
export default function globalSetup() {
  const run = (extra: string[]) =>
    execFileSync(
      process.execPath,
      ['--import', 'tsx', 'scripts/create-admin.ts', '--email', E2E_OWNER.email, ...extra],
      {
        env: { ...process.env, ADMIN_PASSWORD: E2E_OWNER.password },
        stdio: 'pipe',
      },
    );
  try {
    run(['--name', E2E_OWNER.name]);
  } catch {
    run(['--promote']);
  }
}
