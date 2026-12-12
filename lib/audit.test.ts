import { describe, expect, it } from 'vitest';
import { redact } from './audit-redact';

describe('redact', () => {
  it('hides secret-looking keys at any depth', () => {
    expect(redact({ appId: 'a', secretKey: 's', nested: { apiToken: 't' } })).toEqual({
      appId: 'a',
      secretKey: '[redacted]',
      nested: { apiToken: '[redacted]' },
    });
  });

  it('covers passwords and keys inside arrays', () => {
    expect(redact([{ password: 'p', name: 'n' }, { webhookSecret: 'w' }])).toEqual([
      { password: '[redacted]', name: 'n' },
      { webhookSecret: '[redacted]' },
    ]);
  });

  it('does not change the input', () => {
    const input = { secretKey: 's' };
    redact(input);
    expect(input).toEqual({ secretKey: 's' });
  });

  it('passes through primitives', () => {
    expect(redact('x')).toBe('x');
    expect(redact(null)).toBe(null);
    expect(redact(undefined)).toBe(undefined);
  });
});
