import { execFileSync } from 'node:child_process';
import { expect, type Page } from '@playwright/test';
import { totp } from './totp';

export async function signIn(page: Page, email: string, password: string, expectUrl: RegExp = /\/admin$/) {
  await page.goto('/admin/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(expectUrl);
}

export async function enterTotp(page: Page, secret: string) {
  await page.getByLabel('Code').fill(totp(secret));
  await page.getByRole('button', { name: 'Verify' }).click();
  await expect(page).toHaveURL(/\/admin$/);
}

/** Creates (or promotes) a Super Admin through the real script. */
export function ensureSuperAdmin(email: string, name: string, password: string) {
  const run = (extra: string[]) =>
    execFileSync(process.execPath, ['--import', 'tsx', 'scripts/create-admin.ts', '--email', email, ...extra], {
      env: { ...process.env, ADMIN_PASSWORD: password },
      stdio: 'pipe',
    });
  try {
    run(['--name', name]);
  } catch {
    run(['--promote']);
  }
}
