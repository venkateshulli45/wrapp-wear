import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { webhookEvent } from '@/lib/db/schema';
import { getIntegrationCredentials } from '@/lib/integrations/config';
import { verifyCashfreeSignature } from '@/lib/payments/cashfree-pg';
import { confirmPaidOrderCore, markPaymentFailed } from '@/lib/payments/confirm';

type CashfreeWebhook = {
  type?: string;
  data?: {
    order?: { order_id?: string };
    payment?: { cf_payment_id?: string | number; payment_status?: string; payment_group?: string };
  };
};

/**
 * POST /api/webhooks/cashfree — payment updates from Cashfree. Checks the signature, stores
 * each event once (replays are acknowledged and ignored), then confirms or fails the payment.
 */
export async function POST(request: Request) {
  const rawBody = await request.text();
  const creds = await getIntegrationCredentials('cashfree');
  const valid = Boolean(
    creds &&
      verifyCashfreeSignature({
        rawBody,
        timestamp: request.headers.get('x-webhook-timestamp') ?? '',
        signature: request.headers.get('x-webhook-signature') ?? '',
        secretKey: creds.secrets.secretKey ?? '',
      }),
  );

  let event: CashfreeWebhook;
  try {
    event = JSON.parse(rawBody) as CashfreeWebhook;
  } catch {
    return Response.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  if (!valid) return Response.json({ error: 'Invalid signature' }, { status: 401 });

  const type = event.type ?? 'UNKNOWN';
  const providerOrderId = event.data?.order?.order_id ?? '';
  const paymentId = event.data?.payment?.cf_payment_id ? String(event.data.payment.cf_payment_id) : '';
  const [stored] = await db
    .insert(webhookEvent)
    .values({
      provider: 'cashfree',
      externalEventId: `${type}:${providerOrderId}:${paymentId}`,
      eventType: type,
      payload: event,
      signatureValid: true,
    })
    .onConflictDoNothing()
    .returning({ id: webhookEvent.id });
  if (!stored) return Response.json({ ok: true, duplicate: true });

  try {
    const info = { providerPaymentId: paymentId || undefined, method: event.data?.payment?.payment_group };
    if (type === 'PAYMENT_SUCCESS_WEBHOOK' && providerOrderId)
      await confirmPaidOrderCore(providerOrderId, { ...info, via: 'webhook' });
    else if (type === 'PAYMENT_FAILED_WEBHOOK' && providerOrderId) await markPaymentFailed(providerOrderId, info);
    await db.update(webhookEvent).set({ processedAt: new Date() }).where(eq(webhookEvent.id, stored.id));
    return Response.json({ ok: true });
  } catch (error) {
    console.error('Cashfree webhook failed', error);
    // Forget the event so Cashfree's retry is processed rather than treated as a duplicate.
    await db.delete(webhookEvent).where(eq(webhookEvent.id, stored.id));
    return Response.json({ error: 'Could not process the event' }, { status: 500 });
  }
}
