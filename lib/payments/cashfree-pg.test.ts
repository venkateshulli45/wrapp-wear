import { createHmac } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { createCashfreeOrder, fetchCashfreeOrderStatus, paymentExpiry, verifyCashfreeSignature } from './cashfree-pg';

const creds = {
  mode: 'sandbox' as const,
  config: { appId: 'TESTAPP' },
  secrets: { secretKey: 'cfsk_test_secret', webhookSecret: 'w' },
};
const json = (status: number, body: unknown) =>
  vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }));

describe('verifyCashfreeSignature', () => {
  const rawBody = '{"type":"PAYMENT_SUCCESS_WEBHOOK","data":{"order":{"order_id":"WW-2026-000123-1"}}}';
  const timestamp = '1765512000000';
  const signature = createHmac('sha256', 'cfsk_test_secret')
    .update(timestamp + rawBody)
    .digest('base64');

  it('accepts Cashfree’s signature', () => {
    expect(verifyCashfreeSignature({ rawBody, timestamp, signature, secretKey: 'cfsk_test_secret' })).toBe(true);
  });

  it('rejects a tampered body, wrong key or missing headers', () => {
    expect(
      verifyCashfreeSignature({ rawBody: `${rawBody} `, timestamp, signature, secretKey: 'cfsk_test_secret' }),
    ).toBe(false);
    expect(verifyCashfreeSignature({ rawBody, timestamp, signature, secretKey: 'other' })).toBe(false);
    expect(verifyCashfreeSignature({ rawBody, timestamp: '', signature, secretKey: 'cfsk_test_secret' })).toBe(false);
    expect(verifyCashfreeSignature({ rawBody, timestamp, signature: 'short', secretKey: 'cfsk_test_secret' })).toBe(
      false,
    );
  });
});

describe('paymentExpiry', () => {
  const placedAt = new Date('2026-12-12T10:00:00.000Z');
  it('ends the payment window when unpaid orders are released, 30 minutes after placing', () => {
    expect(paymentExpiry(placedAt, new Date('2026-12-12T10:02:00.000Z')).toISOString()).toBe(
      '2026-12-12T10:30:00.000Z',
    );
  });
  it('still leaves 16 minutes (Cashfree’s minimum is 15) for a late retry', () => {
    expect(paymentExpiry(placedAt, new Date('2026-12-12T10:25:00.000Z')).toISOString()).toBe(
      '2026-12-12T10:41:00.000Z',
    );
  });
});

describe('createCashfreeOrder', () => {
  it('sends the order in rupees with a 10-digit phone and returns the session id', async () => {
    const fetchImpl = json(200, { payment_session_id: 'session_abc', order_status: 'ACTIVE' });
    const result = await createCashfreeOrder(
      creds,
      {
        providerOrderId: 'WW-2026-000123-1',
        amountPaise: 142550,
        customer: { id: 'user-1', name: 'Ravi Teja', phone: '+919848011111' },
        returnUrl: 'http://localhost:3100/checkout/return?order=WW-2026-000123',
        notifyUrl: 'http://localhost:3100/api/webhooks/cashfree',
        expiresAt: new Date('2026-12-12T10:30:00.000Z'),
      },
      fetchImpl,
    );
    expect(result).toEqual({ paymentSessionId: 'session_abc' });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://sandbox.cashfree.com/pg/orders');
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({
      order_id: 'WW-2026-000123-1',
      order_amount: 1425.5,
      order_currency: 'INR',
      order_expiry_time: '2026-12-12T10:30:00.000Z',
      customer_details: { customer_id: 'user-1', customer_name: 'Ravi Teja', customer_phone: '9848011111' },
      order_meta: {
        return_url: 'http://localhost:3100/checkout/return?order=WW-2026-000123',
        notify_url: 'http://localhost:3100/api/webhooks/cashfree',
      },
    });
    expect(init.headers).toMatchObject({ 'x-client-id': 'TESTAPP', 'x-api-version': '2023-08-01' });
  });

  it('explains failures without leaking Cashfree’s reply', async () => {
    await expect(
      createCashfreeOrder(
        creds,
        {
          providerOrderId: 'x',
          amountPaise: 100,
          customer: { id: 'u', name: 'n', phone: '+919848011111' },
          returnUrl: 'r',
          notifyUrl: 'n',
          expiresAt: new Date(),
        },
        json(401, { message: 'authentication failed' }),
      ),
    ).rejects.toThrow('Couldn’t start the online payment. Try again, or choose cash on delivery.');
  });
});

describe('fetchCashfreeOrderStatus', () => {
  it('maps Cashfree’s order status', async () => {
    expect(await fetchCashfreeOrderStatus(creds, 'WW-1-1', json(200, { order_status: 'PAID' }))).toBe('PAID');
    expect(await fetchCashfreeOrderStatus(creds, 'WW-1-1', json(200, { order_status: 'ACTIVE' }))).toBe('ACTIVE');
    expect(await fetchCashfreeOrderStatus(creds, 'WW-1-1', json(404, {}))).toBe('UNKNOWN');
    expect(
      await fetchCashfreeOrderStatus(
        creds,
        'WW-1-1',
        vi.fn(async () => {
          throw new TypeError('offline');
        }),
      ),
    ).toBe('UNKNOWN');
  });
});
