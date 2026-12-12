import { randomBytes } from 'node:crypto';
import { deflateSync } from 'node:zlib';
import { expect, test } from '@playwright/test';
import { ensureSuperAdmin, signIn } from './helpers/admin';

test.describe.configure({ mode: 'serial' });

// Its own Super Admin, so signing in here never signs the other specs' admin out (3-device limit).
const E2E_OWNER = { email: 'e2e-shop@example.com', name: 'E2E Shop', password: 'E2E-Shop-Password-1' };
test.beforeAll(() => ensureSuperAdmin(E2E_OWNER.email, E2E_OWNER.name, E2E_OWNER.password));

const tag = Date.now().toString(36);
const productName = `Rushikonda Test Shirt ${tag}`;
const mobile = `9${String(Date.now()).slice(-6)}${String(Math.floor(Math.random() * 900) + 100)}`;

/** A real PNG of noise, about 1.5 MB like a phone photo, so the upload passes the content check. */
function phonePhotoPng(size = 720): Buffer {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf: Buffer) => {
    let c = 0xffffffff;
    for (const byte of buf) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type), data]);
    const sum = Buffer.alloc(4);
    sum.writeUInt32BE(crc(body));
    return Buffer.concat([len, body, sum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8;
  header[9] = 2;
  // Each row: filter byte 0, then RGB noise (which doesn't compress).
  const pixels = Buffer.concat(
    Array.from({ length: size }, () => Buffer.concat([Buffer.from([0]), randomBytes(size * 3)])),
  );
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(pixels, { level: 0 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

let productUrl = '';
let orderNumber = '';

test('staff create a product with a phone-size photo and publish it', async ({ page }) => {
  await signIn(page, E2E_OWNER.email, E2E_OWNER.password);
  await page.goto('/admin/products/new');
  await page.getByLabel('Product name').fill(productName);
  await page.getByLabel('MRP').fill('1999');
  await page.getByLabel('Selling price').fill('1499');
  await page.getByLabel('Stock for size M').fill('5');
  await page.getByLabel('Description').fill('Breathable cotton for Vizag summers.');
  await page.getByRole('button', { name: 'Create draft' }).click();
  await expect(page).toHaveURL(/\/admin\/products\/[0-9a-f-]{36}$/);

  await page
    .getByLabel('Upload photos')
    .setInputFiles({ name: 'shirt.png', mimeType: 'image/png', buffer: phonePhotoPng() });
  await expect(page.getByText('Card photo')).toBeVisible();
  await page.getByRole('button', { name: 'Publish' }).click();
  await expect(page.getByText('Published. It’s live on the store.')).toBeVisible();
  productUrl = (await page.getByRole('link', { name: 'View on the store' }).getAttribute('href')) ?? '';
  expect(productUrl).toMatch(/^\/p\/rushikonda-test-shirt-/);
});

test('a new customer finds it, adds size M and orders with cash on delivery', async ({ page }) => {
  await page.goto(`/products?q=${encodeURIComponent(productName)}`);
  await expect(page.getByRole('heading', { name: productName, exact: true })).toBeVisible();
  await expect(page.getByText('25% off').first()).toBeVisible();
  await page.getByRole('heading', { name: productName, exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${productUrl}$`));

  await page.getByRole('button', { name: 'Add to cart' }).click();
  await expect(page.getByText('Choose a size first.')).toBeVisible();
  await page.getByRole('button', { name: 'Size M' }).click();
  await page.getByRole('button', { name: 'Add to cart' }).click();
  await expect(page.getByRole('link', { name: 'Cart, 1 item' })).toBeVisible();

  await page.goto('/cart');
  await page.getByRole('button', { name: 'Place order' }).click();
  await expect(page).toHaveURL(/\/login\?next=%2Fcheckout/);
  await page.getByRole('link', { name: 'Create an account' }).click();
  await page.getByLabel('Your name').fill('Sai Charan');
  await page.getByLabel('Mobile number').fill(mobile);
  await page.getByLabel('Password').fill('coastal-shopper-1');
  await page.getByRole('button', { name: 'Create account' }).click();

  await expect(page).toHaveURL(/\/checkout$/);
  await expect(page.getByText(productName)).toBeVisible();
  await page.getByLabel('PIN code').fill('530017');
  await expect(page.getByText('Delivers to Visakhapatnam in about 1 day')).toBeVisible();
  await page.getByLabel('House no., building, street').fill('9-1-1 Beach Road');
  await page.getByLabel('Town or city').fill('Visakhapatnam');
  await page.getByRole('button', { name: 'Deliver here' }).click();
  await expect(page.getByText('9-1-1 Beach Road')).toBeVisible();

  await page.getByText('Cash on delivery', { exact: true }).click();
  await page.getByRole('button', { name: 'Place order' }).click();
  await expect(page).toHaveURL(/\/account\/orders\/WW-\d{4}-\d{6,}\?placed=1$/);
  await expect(page.getByText('Order placed. Thank you!')).toBeVisible();
  orderNumber = page.url().match(/WW-\d{4}-\d{6,}/)?.[0] ?? '';
  expect(orderNumber).not.toBe('');
});

test('the order reaches the admin and stock went down by one', async ({ page }) => {
  await signIn(page, E2E_OWNER.email, E2E_OWNER.password);
  await page.goto(`/admin/orders?group=to_pack&q=${orderNumber}`);
  await expect(page.getByRole('link', { name: orderNumber })).toBeVisible();

  await page.goto(`/admin/products?q=${encodeURIComponent(productName)}`);
  await page.getByRole('link', { name: new RegExp(productName) }).click();
  await expect(page.getByLabel('Stock for size M')).toHaveValue('4');
});

test('anyone can track the order with its number and mobile', async ({ page }) => {
  await page.goto(`/track?order=${orderNumber.toLowerCase()}&mobile=${mobile}`);
  await expect(page.getByRole('heading', { name: `Order ${orderNumber}` })).toBeVisible();
  await page.goto(`/track?order=${orderNumber}&mobile=9000000000`);
  await expect(page.getByText('We couldn’t find an order with that number and mobile.')).toBeVisible();
});
