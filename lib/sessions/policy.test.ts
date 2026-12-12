import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SESSION_POLICY,
  isIdleExpired,
  isLifetimeExpired,
  parseUserAgent,
  sessionExpiresAt,
  sessionsToEvict,
  shouldTouchSession,
} from './policy';

const now = new Date('2026-12-12T10:00:00Z');
const at = (time: string) => new Date(`2026-12-12T${time}:00Z`);

describe('sessionExpiresAt', () => {
  it('gives customers 30 days', () => {
    expect(sessionExpiresAt('customer', DEFAULT_SESSION_POLICY, now).toISOString()).toBe('2027-01-11T10:00:00.000Z');
  });

  it('gives staff 12 hours', () => {
    expect(sessionExpiresAt('order_manager', DEFAULT_SESSION_POLICY, now).toISOString()).toBe(
      '2026-12-12T22:00:00.000Z',
    );
    expect(sessionExpiresAt('super_admin', DEFAULT_SESSION_POLICY, now).toISOString()).toBe('2026-12-12T22:00:00.000Z');
  });

  it('treats unknown roles as customers', () => {
    expect(sessionExpiresAt('hacker', DEFAULT_SESSION_POLICY, now).toISOString()).toBe('2027-01-11T10:00:00.000Z');
    expect(sessionExpiresAt(null, DEFAULT_SESSION_POLICY, now).toISOString()).toBe('2027-01-11T10:00:00.000Z');
  });
});

describe('sessionsToEvict', () => {
  const s = (id: string, time: string) => ({ id, createdAt: at(time) });

  it('evicts the oldest so the new session fits', () => {
    expect(sessionsToEvict([s('b', '09:00'), s('a', '08:00'), s('c', '09:30')], 3)).toEqual(['a']);
  });

  it('evicts nothing when there is room', () => {
    expect(sessionsToEvict([s('a', '08:00')], 3)).toEqual([]);
  });

  it('evicts several when far over the limit', () => {
    const five = [s('e', '10:00'), s('a', '06:00'), s('d', '09:00'), s('b', '07:00'), s('c', '08:00')];
    expect(sessionsToEvict(five, 3)).toEqual(['a', 'b', 'c']);
  });
});

describe('idle and lifetime checks', () => {
  it('expires after the idle window', () => {
    expect(isIdleExpired(at('10:00'), at('11:01'), 60)).toBe(true);
    expect(isIdleExpired(at('10:00'), at('10:59'), 60)).toBe(false);
  });

  it('touches sessions older than 5 minutes', () => {
    expect(shouldTouchSession(at('10:00'), at('10:04'))).toBe(false);
    expect(shouldTouchSession(at('10:00'), at('10:06'))).toBe(true);
  });

  it('ends staff sessions after their lifetime from creation', () => {
    expect(isLifetimeExpired('admin', at('00:00'), at('12:01'), DEFAULT_SESSION_POLICY)).toBe(true);
    expect(isLifetimeExpired('admin', at('00:00'), at('11:59'), DEFAULT_SESSION_POLICY)).toBe(false);
  });
});

describe('parseUserAgent', () => {
  it('reads Chrome on Android as mobile', () => {
    const ua =
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
    expect(parseUserAgent(ua)).toEqual({ browser: 'Chrome', os: 'Android', device: 'mobile' });
  });

  it('reads Edge on Windows as desktop', () => {
    const ua =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0';
    expect(parseUserAgent(ua)).toEqual({ browser: 'Edge', os: 'Windows', device: 'desktop' });
  });

  it('reads Safari on iPad as tablet', () => {
    const ua =
      'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
    expect(parseUserAgent(ua)).toEqual({ browser: 'Safari', os: 'iPadOS', device: 'tablet' });
  });

  it('handles missing user agents', () => {
    expect(parseUserAgent(null)).toEqual({ browser: 'Unknown', os: 'Unknown', device: 'unknown' });
    expect(parseUserAgent('')).toEqual({ browser: 'Unknown', os: 'Unknown', device: 'unknown' });
  });
});
