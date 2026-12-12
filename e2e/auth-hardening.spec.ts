import { expect, test } from '@playwright/test';
import { enterTotp, ensureSuperAdmin, signIn } from './helpers/admin';
import { E2E_BASE_URL } from './e2e-env';
import { createConfirmedOrder, sql } from './helpers/db';
import { totp } from './helpers/totp';

const ORIGIN = { origin: E2E_BASE_URL };

// Its own Super Admin, so these tests don't use up the shared e2e owner's device limit.
const E2E_OWNER = { email: 'e2e-hardening@example.com', name: 'E2E Hardening', password: 'E2E-Hardening-Password-1' };
test.beforeAll(() => ensureSuperAdmin(E2E_OWNER.email, E2E_OWNER.name, E2E_OWNER.password));

test('Better Auth’s own admin and phone-OTP endpoints are switched off', async ({ page }) => {
  await signIn(page, E2E_OWNER.email, E2E_OWNER.password);
  const me = await (await page.request.get('/api/auth/get-session')).json();
  const blocked = [
    ['/api/auth/admin/set-role', { userId: me.user.id, role: 'super_admin' }],
    [
      '/api/auth/admin/create-user',
      { email: 'x@example.com', password: 'Password-12345', name: 'X', role: 'super_admin' },
    ],
    ['/api/auth/admin/set-user-password', { userId: me.user.id, newPassword: 'Password-12345' }],
    ['/api/auth/admin/impersonate-user', { userId: me.user.id }],
    ['/api/auth/phone-number/send-otp', { phoneNumber: '+917000000000' }],
    ['/api/auth/phone-number/request-password-reset', { phoneNumber: '+917000000000' }],
  ] as const;
  for (const [path, body] of blocked) {
    const response = await page.request.post(path, { data: body, headers: ORIGIN });
    expect(response.status(), path).toBe(404);
  }
});

test('a staff session keeps its 12-hour limit even after the browser refreshes it', async ({ page }) => {
  await signIn(page, E2E_OWNER.email, E2E_OWNER.password);
  await page.request.get('/api/auth/get-session');
  await page.request.get('/api/auth/get-session');
  const db = sql();
  try {
    const rows = await db`SELECT extract(epoch FROM s.expires_at - s.created_at) / 3600 AS hours
                          FROM session s JOIN "user" u ON u.id = s.user_id
                          WHERE u.email = ${E2E_OWNER.email} ORDER BY s.created_at DESC LIMIT 1`;
    expect(Number(rows[0].hours)).toBeLessThanOrEqual(12.01);
  } finally {
    await db.end();
  }
});

test('a password without the two-step code signs out none of the person’s devices', async ({ browser }) => {
  test.setTimeout(90_000);
  const tag = Date.now().toString(36);
  const person = { email: `e2e-2fa-${tag}@example.com`, name: `Two Step ${tag}`, password: 'Two-Step-Password-1' };
  ensureSuperAdmin(person.email, person.name, person.password);

  const first = await (await browser.newContext()).newPage();
  await signIn(first, person.email, person.password);
  await first.goto('/admin/two-factor/setup');
  await first.getByLabel('Confirm your password').fill(person.password);
  await first.getByRole('button', { name: 'Continue' }).click();
  const secret = (await first.locator('code').textContent())?.trim() ?? '';
  await first.getByLabel('6-digit code').fill(totp(secret));
  await first.getByRole('button', { name: 'Turn on two-step verification' }).click();
  await first.getByRole('button', { name: 'I’ve saved them' }).click();
  await expect(first).toHaveURL(/\/admin$/);

  const devices = [first];
  for (let i = 0; i < 2; i++) {
    const page = await (await browser.newContext()).newPage();
    await signIn(page, person.email, person.password, /\/admin\/two-factor/);
    await enterTotp(page, secret);
    devices.push(page);
  }

  const intruder = await (await browser.newContext()).newPage();
  await signIn(intruder, person.email, person.password, /\/admin\/two-factor/);

  for (const device of devices) {
    await device.goto('/admin/orders');
    await expect(device).toHaveURL(/\/admin\/orders/);
  }
});

test('a Super Admin can still view the store as a customer, and come back', async ({ page }) => {
  const order = await createConfirmedOrder();
  await signIn(page, E2E_OWNER.email, E2E_OWNER.password);
  await page.goto(`/admin/users/${order.customerId}`);
  await page.getByRole('button', { name: /^View store as/ }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'View store as customer' }).click();
  await expect(page).toHaveURL(`${E2E_BASE_URL}/`);
  await expect(page.getByText('You’re viewing the store as E2E Customer.')).toBeVisible();
  await page.getByRole('button', { name: 'Back to admin' }).click();
  await expect(page).toHaveURL(/\/admin\/users/);
});
