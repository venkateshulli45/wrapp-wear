import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { getEnv } from '@/lib/env';

/**
 * AES-256-GCM encryption for external app secrets stored in the database.
 * Payload format: `v1:<iv b64>:<auth tag b64>:<ciphertext b64>`. The version
 * prefix leaves room to rotate to a new key later.
 */

const VERSION = 'v1';
const IV_BYTES = 12;

export class SecretDecryptError extends Error {
  constructor(message = 'Stored secret could not be decrypted') {
    super(message);
    this.name = 'SecretDecryptError';
  }
}

function defaultKey(): Buffer {
  return Buffer.from(getEnv().INTEGRATION_ENCRYPTION_KEY, 'base64');
}

export function encryptSecret(plaintext: string, key: Buffer = defaultKey()): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [VERSION, iv.toString('base64'), tag.toString('base64'), data.toString('base64')].join(':');
}

export function decryptSecret(payload: string, key: Buffer = defaultKey()): string {
  const parts = payload.split(':');
  if (parts.length !== 4 || parts[0] !== VERSION) throw new SecretDecryptError('Unknown secret format');
  const [, iv, tag, data] = parts;
  try {
    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64'));
    decipher.setAuthTag(Buffer.from(tag, 'base64'));
    return Buffer.concat([decipher.update(Buffer.from(data, 'base64')), decipher.final()]).toString('utf8');
  } catch {
    throw new SecretDecryptError();
  }
}

/** `••••` plus the last 4 characters; short values are fully hidden. */
export function secretHint(value: string): string {
  return value.length <= 4 ? '••••' : `••••${value.slice(-4)}`;
}
