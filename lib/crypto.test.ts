import { describe, expect, it } from 'vitest';
import { decryptSecret, encryptSecret, SecretDecryptError, secretHint } from './crypto';

const key = Buffer.alloc(32, 7);
const otherKey = Buffer.alloc(32, 9);

describe('encryptSecret / decryptSecret', () => {
  it('round-trips text', () => {
    const payload = encryptSecret('cfsk_ma_test_123', key);
    expect(payload.startsWith('v1:')).toBe(true);
    expect(decryptSecret(payload, key)).toBe('cfsk_ma_test_123');
  });

  it('uses a fresh IV each time', () => {
    expect(encryptSecret('same', key)).not.toBe(encryptSecret('same', key));
  });

  it('rejects tampered ciphertext', () => {
    const [v, iv, tag, data] = encryptSecret('secret value', key).split(':');
    const flipped = Buffer.from(data, 'base64');
    flipped[0] ^= 0xff;
    expect(() => decryptSecret([v, iv, tag, flipped.toString('base64')].join(':'), key)).toThrow(SecretDecryptError);
  });

  it('rejects the wrong key', () => {
    expect(() => decryptSecret(encryptSecret('secret', key), otherKey)).toThrow(SecretDecryptError);
  });

  it('rejects garbage', () => {
    expect(() => decryptSecret('garbage', key)).toThrow(SecretDecryptError);
    expect(() => decryptSecret('v2:a:b:c', key)).toThrow(SecretDecryptError);
  });
});

describe('secretHint', () => {
  it('shows only the last 4 characters', () => {
    expect(secretHint('sk_live_abcd1a2b')).toBe('••••1a2b');
  });

  it('hides short values entirely', () => {
    expect(secretHint('abc')).toBe('••••');
    expect(secretHint('abcd')).toBe('••••');
  });
});
