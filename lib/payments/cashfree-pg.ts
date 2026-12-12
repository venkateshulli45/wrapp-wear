import { createHmac, timingSafeEqual } from 'node:crypto';
import { cashfreeBaseUrl, cashfreeHeaders } from '@/lib/integrations/cashfree';
import type { Credentials, FetchLike } from '@/lib/integrations/state';
import { GuardError } from '@/lib/users/guards';

/**
 * Cashfree Payment Gateway (API version 2023-08-01): create an order to get a payment
 * session, look up an order's status, and check webhook signatures. Verify paths and
 * payload names against Cashfree's docs when live keys are issued.
 */

export type CashfreeOrderStatus = 'PAID' | 'ACTIVE' | 'EXPIRED' | 'TERMINATED' | 'UNKNOWN';

const MINUTE = 60_000;

/**
 * When a payment session stops taking money: when unpaid orders are released (30 minutes after
 * placing), but never sooner than 16 minutes from now, as Cashfree needs at least 15. A payment
 * in that overlap is still recorded and flagged for a refund.
 */
export function paymentExpiry(placedAt: Date, now: Date = new Date()): Date {
  return new Date(Math.max(placedAt.getTime() + 30 * MINUTE, now.getTime() + 16 * MINUTE));
}

export async function createCashfreeOrder(
  creds: Credentials,
  input: {
    providerOrderId: string;
    amountPaise: number;
    customer: { id: string; name: string; phone: string };
    returnUrl: string;
    notifyUrl: string;
    /** After this Cashfree refuses payment (see paymentExpiry). */
    expiresAt: Date;
  },
  fetchImpl: FetchLike = fetch,
): Promise<{ paymentSessionId: string }> {
  const failure = new GuardError('Couldn’t start the online payment. Try again, or choose cash on delivery.');
  try {
    const response = await fetchImpl(`${cashfreeBaseUrl(creds.mode)}/orders`, {
      method: 'POST',
      headers: { ...cashfreeHeaders(creds), 'content-type': 'application/json' },
      body: JSON.stringify({
        order_id: input.providerOrderId,
        order_amount: Math.round(input.amountPaise) / 100,
        order_currency: 'INR',
        order_expiry_time: input.expiresAt.toISOString(),
        customer_details: {
          customer_id: input.customer.id,
          customer_name: input.customer.name,
          customer_phone: input.customer.phone.replace(/^\+91/, ''),
        },
        order_meta: { return_url: input.returnUrl, notify_url: input.notifyUrl },
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) throw failure;
    const body = (await response.json()) as { payment_session_id?: string };
    if (!body.payment_session_id) throw failure;
    return { paymentSessionId: body.payment_session_id };
  } catch {
    throw failure;
  }
}

export async function fetchCashfreeOrderStatus(
  creds: Credentials,
  providerOrderId: string,
  fetchImpl: FetchLike = fetch,
): Promise<CashfreeOrderStatus> {
  try {
    const response = await fetchImpl(`${cashfreeBaseUrl(creds.mode)}/orders/${encodeURIComponent(providerOrderId)}`, {
      method: 'GET',
      headers: cashfreeHeaders(creds),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) return 'UNKNOWN';
    const body = (await response.json()) as { order_status?: string };
    return (
      (['PAID', 'ACTIVE', 'EXPIRED', 'TERMINATED'] as const).find((status) => status === body.order_status) ?? 'UNKNOWN'
    );
  } catch {
    return 'UNKNOWN';
  }
}

/** Cashfree signs webhooks with base64(HMAC-SHA256(timestamp + raw body, secret key)). */
export function verifyCashfreeSignature(input: {
  rawBody: string;
  timestamp: string;
  signature: string;
  secretKey: string;
}): boolean {
  if (!input.timestamp || !input.signature || !input.secretKey) return false;
  const expected = createHmac('sha256', input.secretKey)
    .update(input.timestamp + input.rawBody)
    .digest();
  const given = Buffer.from(input.signature, 'base64');
  return given.length === expected.length && timingSafeEqual(given, expected);
}
