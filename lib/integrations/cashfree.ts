import type { ConnectionResult, Credentials, FetchLike } from './state';

/**
 * Cashfree Payment Gateway API. Base URLs and headers per Cashfree's PG API (version 2023-08-01).
 * Verify against current Cashfree docs when live keys are issued.
 */
export const CASHFREE_API_VERSION = '2023-08-01';

export function cashfreeBaseUrl(mode: Credentials['mode']): string {
  return mode === 'live' ? 'https://api.cashfree.com/pg' : 'https://sandbox.cashfree.com/pg';
}

export function cashfreeHeaders(credentials: Credentials): Record<string, string> {
  return {
    'x-client-id': credentials.config.appId ?? '',
    'x-client-secret': credentials.secrets.secretKey ?? '',
    'x-api-version': CASHFREE_API_VERSION,
    accept: 'application/json',
  };
}

/** Looks up an order that can't exist: 404 means the keys were accepted, 401 means they weren't. */
export async function testCashfreeConnection(
  credentials: Credentials,
  fetchImpl: FetchLike = fetch,
): Promise<ConnectionResult> {
  try {
    const response = await fetchImpl(`${cashfreeBaseUrl(credentials.mode)}/orders/WW-CONNECTION-TEST`, {
      method: 'GET',
      headers: cashfreeHeaders(credentials),
      signal: AbortSignal.timeout(10_000),
    });
    if (response.status === 401 || response.status === 403)
      return { ok: false, message: 'Invalid App ID or Secret Key' };
    if (response.status === 404 || response.ok) return { ok: true, message: 'Credentials accepted' };
    return { ok: false, message: `Cashfree answered with status ${response.status}` };
  } catch {
    return { ok: false, message: 'Could not reach Cashfree' };
  }
}
