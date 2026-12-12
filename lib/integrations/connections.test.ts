import { describe, expect, it, vi } from 'vitest';
import { testCashfreeConnection } from './cashfree';
import { testDelhiveryConnection } from './delhivery';

const respond = (status: number, body: unknown = {}) =>
  vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }));

const cashfree = {
  mode: 'sandbox' as const,
  config: { appId: 'TEST' },
  secrets: { secretKey: 's', webhookSecret: 'w' },
};
const delhivery = {
  mode: 'sandbox' as const,
  config: { pickupLocationName: 'Wrrap Wear VSKP', pickupPincode: '530017' },
  secrets: { apiToken: 't' },
};

describe('testCashfreeConnection', () => {
  it('reports rejected credentials', async () => {
    expect(await testCashfreeConnection(cashfree, respond(401))).toEqual({
      ok: false,
      message: 'Invalid App ID or Secret Key',
    });
  });

  it('treats “order not found” as accepted credentials and calls the sandbox', async () => {
    const fetchImpl = respond(404, { message: 'order not found' });
    expect(await testCashfreeConnection(cashfree, fetchImpl)).toEqual({ ok: true, message: 'Credentials accepted' });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://sandbox.cashfree.com/pg/orders/WW-CONNECTION-TEST');
    expect(init.headers).toMatchObject({
      'x-client-id': 'TEST',
      'x-client-secret': 's',
      'x-api-version': '2023-08-01',
    });
  });

  it('reports network failures plainly', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError('fetch failed');
    });
    expect(await testCashfreeConnection(cashfree, fetchImpl)).toEqual({
      ok: false,
      message: 'Could not reach Cashfree',
    });
  });
});

describe('testDelhiveryConnection', () => {
  it('reports a rejected token', async () => {
    expect(await testDelhiveryConnection(delhivery, respond(401))).toEqual({ ok: false, message: 'Invalid API token' });
  });

  it('warns when the pickup PIN is not serviceable', async () => {
    expect(await testDelhiveryConnection(delhivery, respond(200, { delivery_codes: [] }))).toEqual({
      ok: false,
      message: 'Token works but pickup PIN is not serviceable',
    });
  });

  it('accepts a working token for a serviceable pickup PIN', async () => {
    const fetchImpl = respond(200, { delivery_codes: [{ postal_code: { pin: 530017 } }] });
    expect(await testDelhiveryConnection(delhivery, fetchImpl)).toEqual({
      ok: true,
      message: 'Token works; pickup PIN 530017 is serviceable',
    });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://staging-express.delhivery.com/c/api/pin-codes/json/?filter_codes=530017');
    expect(init.headers).toMatchObject({ Authorization: 'Token t' });
  });
});
