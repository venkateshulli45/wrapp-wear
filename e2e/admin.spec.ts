import { type Browser, expect, type Page, test } from '@playwright/test';
import { E2E_OWNER } from './global-setup';
import { createConfirmedOrder } from './helpers/db';

test.describe.configure({ mode: 'serial' });

const tag = Date.now().toString(36);
const manager = { email: `e2e-om-${tag}@example.com`, name: `Priya OM ${tag}`, password: 'Packing-Password-42' };
const cashfreeSecret = `cfsk_e2e_secret_${tag}_1a2b`;

async function signIn(page: Page, email: string, password: string) {
  await page.goto('/admin/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/admin$/);
}

async function managerPage(browser: Browser) {
  const context = await browser.newContext();
  return context.newPage();
}

let owner: Page;
let om: Page;

test('a Super Admin invites an Order Manager who joins with the link', async ({ browser }) => {
  owner = await (await browser.newContext()).newPage();
  await signIn(owner, E2E_OWNER.email, E2E_OWNER.password);

  await owner.goto('/admin/users');
  await owner.getByRole('button', { name: 'Invite staff' }).click();
  await owner.getByLabel('Email').fill(manager.email);
  await owner.getByRole('button', { name: 'Create invite link' }).click();
  const link = await owner.getByRole('textbox', { name: 'Invite link', exact: true }).inputValue();
  expect(link).toMatch(/\/admin\/invite\/[A-Za-z0-9_-]{43}$/);
  await owner.keyboard.press('Escape');

  om = await managerPage(browser);
  await om.goto(new URL(link).pathname);
  await om.getByLabel('Your name').fill(manager.name);
  await om.getByLabel('Password', { exact: true }).fill(manager.password);
  await om.getByLabel('Type it again').fill(manager.password);
  await om.getByRole('button', { name: 'Create my account' }).click();
  await expect(om).toHaveURL(/\/admin$/);
  await expect(om.getByRole('navigation', { name: 'Admin' }).getByRole('link')).toHaveText([
    'Overview',
    'Orders',
    'Users',
  ]);
});

test('the Order Manager is kept out of settings, sessions and the audit log', async () => {
  for (const path of ['/admin/settings', '/admin/sessions', '/admin/audit-log']) {
    await om.goto(path);
    await expect(om.getByRole('heading', { name: "You don't have access to this page" })).toBeVisible();
  }
});

test('the Order Manager packs an order and it shows in the timeline and audit log', async () => {
  const order = await createConfirmedOrder();
  await om.goto(`/admin/orders/${order.id}`);
  await om.getByRole('button', { name: 'Mark packed' }).click();
  await om.getByRole('alertdialog').getByRole('button', { name: 'Mark packed' }).click();
  await expect(om.getByText('Marked packed')).toBeVisible();
  await expect(om.getByText(`by ${manager.name}`)).toBeVisible();

  await owner.goto('/admin/audit-log?action=order.');
  const entry = owner.locator('summary', { hasText: manager.name }).first();
  await expect(entry).toContainText('Changed an order’s status');
});

test('signing the Order Manager out everywhere ends their session', async () => {
  await owner.goto('/admin/users');
  await owner.getByRole('link', { name: manager.name }).click();
  await owner.getByRole('button', { name: 'Sign out everywhere' }).click();
  await owner.getByRole('alertdialog').getByRole('button', { name: 'Sign out everywhere' }).click();
  await expect(owner.getByText('Signed out on every device')).toBeVisible();

  await om.goto('/admin/orders');
  await expect(om).toHaveURL(/\/admin\/login/);
});

test('Cashfree keys are stored without ever being shown again', async () => {
  await owner.goto('/admin/settings/integrations/cashfree');
  await owner.getByLabel('App ID').fill(`E2E-APP-${tag}`);
  await owner.getByLabel('Secret key').fill(cashfreeSecret);
  await owner.getByLabel('Webhook secret').fill(`whsec_${tag}_9z9z`);
  await owner.getByRole('button', { name: 'Save' }).click();
  await expect(owner.getByText('Cashfree settings saved')).toBeVisible();

  await owner.reload();
  await expect(owner.getByLabel('Secret key')).toHaveAttribute('placeholder', '••••1a2b');
  await expect(owner.getByLabel('Secret key')).toHaveValue('');
  expect(await owner.content()).not.toContain(cashfreeSecret);
});

test('a Super Admin can’t change their own role', async () => {
  await owner.goto('/admin/users');
  await owner.getByRole('link', { name: E2E_OWNER.name }).click();
  await expect(owner.getByText('You can’t change your own role.')).toBeVisible();
});
