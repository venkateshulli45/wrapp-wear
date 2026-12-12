import { createHmac } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/lib/db';
import { integration, order, orderStatusHistory, webhookEvent } from '@/lib/db/schema';
import { clearIntegrationCache, saveIntegrationCore } from '@/lib/integrations/config';
import { recordPaymentAttempt } from '@/lib/payments/confirm';
import { createLiveProduct } from '@/test/catalog-fixtures';
import { createOrder, createUser } from '@/test/fixtures';
import { POST as cron } from '@/app/api/cron/release-unpaid/route';
import { POST } from '@/app/api/webhooks/cashfree/route';

const SECRET = 'cfsk_webhook_test_secret';

function signedRequest(body: unknown, secret = SECRET) {
  const rawBody = JSON.stringify(body);
  const timestamp = String(Date.now());
  const signature = createHmac('sha256', secret)
    .update(timestamp + rawBody)
    .digest('base64');
  return new Request('http://localhost/api/webhooks/cashfree', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-webhook-timestamp': timestamp, 'x-webhook-signature': signature },
    body: rawBody,
  });
}

async function pendingOrder() {
  const shopper = await createUser();
  const { variants } = await createLiveProduct({ M: 3 });
  const o = await createOrder({
    userId: shopper.id,
    variantId: variants.M,
    status: 'pending_payment',
    paymentMethod: 'prepaid',
  });
  await db.update(order).set({ paymentStatus: 'pending' }).where(eq(order.id, o.id));
  return { o, providerOrderId: await recordPaymentAttempt(o.id, o.totalPaise, 'session') };
}

const success = (providerOrderId: string, paymentId: string) => ({
  type: 'PAYMENT_SUCCESS_WEBHOOK',
  data: {
    order: { order_id: providerOrderId },
    payment: { cf_payment_id: paymentId, payment_status: 'SUCCESS', payment_group: 'upi' },
  },
});

describe('Cashfree webhook (db)', () => {
  beforeEach(async () => {
    await db.delete(integration).where(eq(integration.provider, 'cashfree'));
    const admin = await createUser({ role: 'super_admin' });
    await saveIntegrationCore(
      { staff: { id: admin.id, role: 'super_admin' }, actor: { userId: admin.id } },
      {
        provider: 'cashfree',
        mode: 'sandbox',
        isEnabled: true,
        config: { appId: 'TEST' },
        secrets: { secretKey: SECRET, webhookSecret: 'unused' },
      },
    );
    clearIntegrationCache();
  });

  it('rejects a bad signature and changes nothing', async () => {
    const { o, providerOrderId } = await pendingOrder();
    const response = await POST(signedRequest(success(providerOrderId, `bad-${o.id}`), 'wrong-secret'));
    expect(response.status).toBe(401);
    const [row] = await db.select().from(order).where(eq(order.id, o.id));
    expect(row.status).toBe('pending_payment');
  });

  it('confirms a paid order once, even when the webhook is replayed', async () => {
    const { o, providerOrderId } = await pendingOrder();
    const body = success(providerOrderId, `pay-${o.id}`);
    expect((await POST(signedRequest(body))).status).toBe(200);
    expect((await POST(signedRequest(body))).status).toBe(200);

    const [row] = await db.select().from(order).where(eq(order.id, o.id));
    expect(row).toMatchObject({ status: 'confirmed', paymentStatus: 'paid' });
    const confirmed = (await db.select().from(orderStatusHistory).where(eq(orderStatusHistory.orderId, o.id))).filter(
      (h) => h.toStatus === 'confirmed',
    );
    expect(confirmed).toHaveLength(1);
    const events = await db
      .select()
      .from(webhookEvent)
      .where(eq(webhookEvent.externalEventId, `PAYMENT_SUCCESS_WEBHOOK:${providerOrderId}:pay-${o.id}`));
    expect(events).toHaveLength(1);
    expect(events[0].processedAt).toBeInstanceOf(Date);
  });
});

describe('release-unpaid job route', () => {
  it('needs the cron secret', async () => {
    expect((await cron(new Request('http://localhost/api/cron/release-unpaid', { method: 'POST' }))).status).toBe(401);
    const ok = await cron(
      new Request('http://localhost/api/cron/release-unpaid', {
        method: 'POST',
        headers: { authorization: `Bearer ${process.env.CRON_SECRET}` },
      }),
    );
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ cancelled: expect.any(Number) });
  });
});
