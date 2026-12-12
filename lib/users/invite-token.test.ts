import { describe, expect, it } from 'vitest';
import { createInviteToken, hashInviteToken, INVITE_TTL_HOURS } from './invite-token';

describe('invite tokens', () => {
  it('creates a 43-character base64url token and its hash', () => {
    const { token, tokenHash } = createInviteToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(hashInviteToken(token)).toBe(tokenHash);
    expect(tokenHash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('never repeats', () => {
    expect(createInviteToken().token).not.toBe(createInviteToken().token);
  });

  it('expires after 72 hours', () => {
    expect(INVITE_TTL_HOURS).toBe(72);
  });
});
