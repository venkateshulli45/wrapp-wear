import 'server-only';
import { eq } from 'drizzle-orm';
import { type AuditActor, recordAudit } from '@/lib/audit';
import { encryptSecret, secretHint } from '@/lib/crypto';
import { db } from '@/lib/db';
import { type IntegrationMode, type IntegrationProvider, integration } from '@/lib/db/schema';
import type { Role } from '@/lib/permissions';
import { GuardError } from '@/lib/users/guards';
import { testCashfreeConnection } from './cashfree';
import { INTEGRATION_DEFINITIONS, INTEGRATION_PROVIDERS, isIntegrationProvider } from './definitions';
import { testDelhiveryConnection } from './delhivery';
import {
  buildIntegrationState,
  type ConnectionResult,
  type Credentials,
  decryptSecrets,
  type IntegrationState,
  mergeSecrets,
} from './state';

export const UNREADABLE_KEYS_MESSAGE = 'Stored keys can’t be read — re-enter them.';
const CACHE_MS = 60_000;
const credentialCache = new Map<IntegrationProvider, { at: number; value: Credentials | null }>();

export function clearIntegrationCache(provider?: IntegrationProvider) {
  if (provider) credentialCache.delete(provider);
  else credentialCache.clear();
}

async function loadRow(provider: IntegrationProvider) {
  const [row] = await db.select().from(integration).where(eq(integration.provider, provider));
  return row ?? null;
}

/** What the settings page may show: never secret values. */
export async function getIntegrationState(provider: IntegrationProvider): Promise<IntegrationState> {
  return buildIntegrationState(await loadRow(provider), undefined, provider);
}

export async function getAllIntegrationStates(): Promise<IntegrationState[]> {
  return Promise.all(INTEGRATION_PROVIDERS.map((provider) => getIntegrationState(provider)));
}

function readCredentials(row: NonNullable<Awaited<ReturnType<typeof loadRow>>>): Credentials | null {
  try {
    return { mode: row.mode, config: row.config, secrets: decryptSecrets(row.secretsCiphertext) };
  } catch {
    return null;
  }
}

/**
 * Keys for server code that calls the provider (checkout, shipping). Null when the app is
 * off or its keys can't be decrypted, so callers treat it as unavailable rather than crash.
 */
export async function getIntegrationCredentials(provider: IntegrationProvider): Promise<Credentials | null> {
  const cached = credentialCache.get(provider);
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.value;
  const row = await loadRow(provider);
  const value = row?.isEnabled ? readCredentials(row) : null;
  credentialCache.set(provider, { at: Date.now(), value });
  return value;
}

export type SaveIntegrationInput = {
  provider: string;
  mode: string;
  isEnabled: boolean;
  config: Record<string, string | undefined>;
  secrets: Record<string, string | undefined>;
};

type Ctx = { staff: { id: string; role: Role }; actor: AuditActor };

const list = (labels: string[]) =>
  labels.length <= 1 ? labels.join('') : `${labels.slice(0, -1).join(', ')} and ${labels.at(-1)}`;

export async function saveIntegrationCore(ctx: Ctx, input: SaveIntegrationInput): Promise<IntegrationState> {
  if (!isIntegrationProvider(input.provider)) throw new GuardError('Unknown external app.');
  const definition = INTEGRATION_DEFINITIONS[input.provider];
  if (definition.comingSoon) throw new GuardError('SMS isn’t available yet.');
  if (input.mode !== 'sandbox' && input.mode !== 'live') throw new GuardError('Choose test or live mode.');
  const mode: IntegrationMode = input.mode;

  const config: Record<string, string> = {};
  for (const field of definition.configFields) {
    const value = input.config[field.key]?.trim() ?? '';
    if (value && field.pattern && !new RegExp(`^(?:${field.pattern})$`).test(value)) {
      throw new GuardError(`Check the ${field.label}.`);
    }
    if (value) config[field.key] = value;
  }

  const row = await loadRow(input.provider);
  const stored = row ? (readCredentials(row)?.secrets ?? {}) : {};
  const allowedSecrets = Object.fromEntries(
    definition.secretFields.map((field) => [field.key, input.secrets[field.key]]),
  );
  const secrets = mergeSecrets(stored, allowedSecrets);
  const replaced = definition.secretFields.map((field) => field.key).filter((key) => input.secrets[key]?.trim());

  if (input.isEnabled) {
    const missing = [
      ...definition.configFields.filter((field) => !config[field.key]),
      ...definition.secretFields.filter((field) => !secrets[field.key]),
    ];
    if (missing.length > 0) {
      throw new GuardError(
        `Fill in ${list(missing.map((field) => field.label))} before turning ${definition.name} on.`,
      );
    }
  }

  const values = {
    mode,
    isEnabled: input.isEnabled,
    config,
    secretsCiphertext: Object.keys(secrets).length > 0 ? encryptSecret(JSON.stringify(secrets)) : null,
    secretsHint: Object.fromEntries(Object.entries(secrets).map(([key, value]) => [key, secretHint(value)])),
    updatedBy: ctx.staff.id,
    updatedAt: new Date(),
  };

  await db.transaction(async (tx) => {
    await tx
      .insert(integration)
      .values({ provider: input.provider as IntegrationProvider, ...values })
      .onConflictDoUpdate({ target: integration.provider, set: values });
    await recordAudit(tx, {
      actor: ctx.actor,
      action: 'integration.updated',
      entityType: 'integration',
      entityId: input.provider,
      before: row ? { mode: row.mode, isEnabled: row.isEnabled, config: row.config } : null,
      after: { mode, isEnabled: input.isEnabled, config, credentialsReplaced: replaced },
    });
  });
  clearIntegrationCache(input.provider);
  return getIntegrationState(input.provider);
}

const TESTERS: Partial<Record<IntegrationProvider, (credentials: Credentials) => Promise<ConnectionResult>>> = {
  cashfree: (credentials) => testCashfreeConnection(credentials),
  delhivery: (credentials) => testDelhiveryConnection(credentials),
};

/** Tries the saved keys against the provider (even while the app is off) and records the result. */
export async function testIntegrationCore(input: { provider: string }): Promise<ConnectionResult> {
  if (!isIntegrationProvider(input.provider) || !TESTERS[input.provider])
    throw new GuardError('This app can’t be tested yet.');
  const row = await loadRow(input.provider);
  if (!row) throw new GuardError('Save the keys first, then test them.');
  const credentials = readCredentials(row);
  const result = credentials
    ? await (TESTERS[input.provider] as (credentials: Credentials) => Promise<ConnectionResult>)(credentials)
    : { ok: false, message: UNREADABLE_KEYS_MESSAGE };
  await db
    .update(integration)
    .set({ lastTestedAt: new Date(), lastTestOk: result.ok, lastTestMessage: result.message })
    .where(eq(integration.provider, input.provider));
  return result;
}
