import { expect, test } from '@playwright/test';

const mobile = () => `9${String(Date.now()).slice(-6)}${String(Math.floor(Math.random() * 900) + 100)}`;

test('sign up with a mobile number, sign out and sign back in', async ({ page }) => {
  const number = mobile();
  const password = 'sea-breeze-2026';

  // My account needs signing in.
  await page.goto('/account');
  await expect(page).toHaveURL(/\/login\?next=%2Faccount/);

  await page.goto('/sign-up');
  await page.getByLabel('Your name').fill('Lakshmi Prasanna');
  await page.getByLabel('Mobile number').fill(`${number.slice(0, 5)} ${number.slice(5)}`);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByRole('heading', { name: 'Hello, Lakshmi' })).toBeVisible();

  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/$/);

  await page.goto('/login?next=/account');
  await page.getByLabel('Mobile number').fill(`+91${number}`);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Hello, Lakshmi' })).toBeVisible();
});

test('a wrong password shows an error and stays on sign-in', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Mobile number').fill('9000000001');
  await page.getByLabel('Password').fill('wrong-password-123');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'incorrect' })).toHaveText(
    'Mobile number or password is incorrect.',
  );
  await expect(page).toHaveURL(/\/login/);
});
