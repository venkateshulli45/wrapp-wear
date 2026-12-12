import { decryptSecret } from '@/lib/crypto';
import type { IntegrationMode, IntegrationProvider } from '@/lib/db/schema/admin';

/** Pure helpers behind the integrations settings page (no database, no request). */

export type IntegrationRow = {
  provider: IntegrationProvider;
  mode: IntegrationMode;
  isEnabled: boolean;
  config: Record<string, string>;
  secretsCiphertext: string | null;
  secretsHint: Record<string, string>;
  lastTestedAt: Date | null;
  lastTestOk: boolean | null;
  lastTestMessage: string | null;
};

export type IntegrationState = {
  provider: IntegrationProvider;
  configured: boolean;
  mode: IntegrationMode;
  isEnabled: boolean;
  config: Record<string, string>;
  secretHints: Record<string, string>;
  /** False when the stored keys can't be decrypted (for example after the encryption key changed). */
  readable: boolean;
  lastTestedAt: Date | null;
  lastTestOk: boolean | null;
  lastTestMessage: string | null;
};

/** Blank submitted secrets keep what is stored; anything typed replaces it. */
export function mergeSecrets(
  stored: Record<string, string>,
  submitted: Record<string, string | undefined>,
): Record<string, string> {
  const merged = { ...stored };
  for (const [field, value] of Object.entries(submitted)) {
    const trimmed = value?.trim();
    if (trimmed) merged[field] = trimmed;
  }
  return merged;
}

export function decryptSecrets(ciphertext: string | null, key?: Buffer): Record<string, string> {
  if (!ciphertext) return {};
  const parsed: unknown = JSON.parse(decryptSecret(ciphertext, key));
  return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
}

export function buildIntegrationState(
  row: IntegrationRow | null,
  key?: Buffer,
  provider?: IntegrationProvider,
): IntegrationState {
  if (!row) {
    return {
      provider: provider as IntegrationProvider,
      configured: false,
      mode: 'sandbox',
      isEnabled: false,
      config: {},
      secretHints: {},
      readable: true,
      lastTestedAt: null,
      lastTestOk: null,
      lastTestMessage: null,
    };
  }
  let readable = true;
  try {
    decryptSecrets(row.secretsCiphertext, key);
  } catch {
    readable = false;
  }
  return {
    provider: row.provider,
    configured: true,
    mode: row.mode,
    isEnabled: row.isEnabled,
    config: row.config,
    secretHints: readable ? row.secretsHint : {},
    readable,
    lastTestedAt: row.lastTestedAt,
    lastTestOk: row.lastTestOk,
    lastTestMessage: row.lastTestMessage,
  };
}

export type ConnectionResult = { ok: boolean; message: string };
export type Credentials = { mode: IntegrationMode; config: Record<string, string>; secrets: Record<string, string> };
export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;
