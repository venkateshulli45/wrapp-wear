import { describe, expect, it } from 'vitest';
import { encryptSecret } from '@/lib/crypto';
import { buildIntegrationState, mergeSecrets } from './state';

const key = Buffer.alloc(32, 3);
const otherKey = Buffer.alloc(32, 4);

describe('mergeSecrets', () => {
  it('keeps stored secrets when the field is left blank', () => {
    expect(mergeSecrets({ secretKey: 'old', webhookSecret: 'w' }, { secretKey: '', webhookSecret: 'new' })).toEqual({
      secretKey: 'old',
      webhookSecret: 'new',
    });
  });

  it('ignores whitespace-only input', () => {
    expect(mergeSecrets({}, { secretKey: '  ' })).toEqual({});
  });

  it('trims new values', () => {
    expect(mergeSecrets({}, { apiToken: '  abc123  ' })).toEqual({ apiToken: 'abc123' });
  });
});

describe('buildIntegrationState', () => {
  const row = {
    provider: 'cashfree' as const,
    mode: 'sandbox' as const,
    isEnabled: true,
    config: { appId: 'TEST123' },
    secretsHint: { secretKey: '••••1a2b' },
    lastTestedAt: null,
    lastTestOk: null,
    lastTestMessage: null,
  };

  it('is readable with the right key and never exposes secrets', () => {
    const state = buildIntegrationState(
      { ...row, secretsCiphertext: encryptSecret(JSON.stringify({ secretKey: 'cfsk_live_1a2b' }), key) },
      key,
    );
    expect(state.readable).toBe(true);
    expect(state.secretHints).toEqual({ secretKey: '••••1a2b' });
    expect(JSON.stringify(state)).not.toContain('cfsk_live_1a2b');
  });

  it('flags keys encrypted with a different key as unreadable', () => {
    const state = buildIntegrationState(
      { ...row, secretsCiphertext: encryptSecret(JSON.stringify({ secretKey: 'x' }), otherKey) },
      key,
    );
    expect(state.readable).toBe(false);
    expect(state.secretHints).toEqual({});
  });

  it('describes a provider that has never been set up', () => {
    expect(buildIntegrationState(null, key, 'delhivery')).toMatchObject({
      provider: 'delhivery',
      configured: false,
      isEnabled: false,
      readable: true,
      mode: 'sandbox',
    });
  });
});
