import { createHash, randomBytes } from 'node:crypto';

export const INVITE_TTL_HOURS = 72;

/** Random invite token for the URL; only its SHA-256 hash is stored. */
export function createInviteToken(): { token: string; tokenHash: string } {
  const token = randomBytes(32).toString('base64url');
  return { token, tokenHash: hashInviteToken(token) };
}

export function hashInviteToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
