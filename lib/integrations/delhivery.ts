import type { ConnectionResult, Credentials, FetchLike } from './state';

/**
 * Delhivery One (B2C) API. Paths per Delhivery's published pin-code serviceability API.
 * Verify against current Delhivery docs when the account's token is issued.
 */
export function delhiveryBaseUrl(mode: Credentials['mode']): string {
  return mode === 'live' ? 'https://track.delhivery.com' : 'https://staging-express.delhivery.com';
}

/** Checks the token by asking whether the pickup PIN code is serviceable. */
export async function testDelhiveryConnection(
  credentials: Credentials,
  fetchImpl: FetchLike = fetch,
): Promise<ConnectionResult> {
  const pin = credentials.config.pickupPincode ?? '';
  try {
    const response = await fetchImpl(
      `${delhiveryBaseUrl(credentials.mode)}/c/api/pin-codes/json/?filter_codes=${encodeURIComponent(pin)}`,
      {
        method: 'GET',
        headers: { Authorization: `Token ${credentials.secrets.apiToken ?? ''}`, accept: 'application/json' },
        signal: AbortSignal.timeout(10_000),
      },
    );
    if (response.status === 401 || response.status === 403) return { ok: false, message: 'Invalid API token' };
    if (!response.ok) return { ok: false, message: `Delhivery answered with status ${response.status}` };
    const body = (await response.json()) as { delivery_codes?: unknown[] };
    if (!body.delivery_codes?.length) return { ok: false, message: 'Token works but pickup PIN is not serviceable' };
    return { ok: true, message: `Token works; pickup PIN ${pin} is serviceable` };
  } catch {
    return { ok: false, message: 'Could not reach Delhivery' };
  }
}
