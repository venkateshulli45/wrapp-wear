import { isStaff } from '@/lib/permissions';

/** Session rules from the `security.sessions` setting (spec §3, Security tab). */
export type SessionPolicy = {
  customerLifetimeDays: number;
  staffLifetimeHours: number;
  staffIdleMinutes: number;
  maxStaffSessions: number;
};

export const DEFAULT_SESSION_POLICY: SessionPolicy = {
  customerLifetimeDays: 30,
  staffLifetimeHours: 12,
  staffIdleMinutes: 60,
  maxStaffSessions: 3,
};

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const TOUCH_AFTER_MS = 5 * MINUTE;

function lifetimeMs(role: string | null | undefined, policy: SessionPolicy): number {
  return isStaff(role) ? policy.staffLifetimeHours * HOUR : policy.customerLifetimeDays * DAY;
}

export function sessionExpiresAt(role: string | null | undefined, policy: SessionPolicy, now: Date): Date {
  return new Date(now.getTime() + lifetimeMs(role, policy));
}

/** True once a session has outlived its role's lifetime, counted from when it was created. */
export function isLifetimeExpired(
  role: string | null | undefined,
  createdAt: Date,
  now: Date,
  policy: SessionPolicy,
): boolean {
  return now.getTime() - createdAt.getTime() > lifetimeMs(role, policy);
}

/** Ids of the oldest sessions to remove so that, after adding one more, at most `max` remain. */
export function sessionsToEvict(existing: { id: string; createdAt: Date }[], max: number): string[] {
  const excess = existing.length + 1 - max;
  if (excess <= 0) return [];
  return [...existing]
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
    .slice(0, excess)
    .map((session) => session.id);
}

/**
 * Ids of sessions to end so that at most `max` remain, always keeping `currentId` and
 * otherwise the newest. Run only for fully signed-in staff, so a password without the
 * two-step code can't push anyone's devices out.
 */
export function sessionsBeyondLimit(
  sessions: { id: string; createdAt: Date }[],
  max: number,
  currentId: string,
): string[] {
  const others = sessions
    .filter((session) => session.id !== currentId)
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  return others
    .slice(Math.max(0, max - 1))
    .reverse()
    .map((session) => session.id);
}

export function isIdleExpired(lastActiveAt: Date, now: Date, idleMinutes: number): boolean {
  return now.getTime() - lastActiveAt.getTime() > idleMinutes * MINUTE;
}

/** Refresh `session.updated_at` at most every 5 minutes so idle tracking is cheap. */
export function shouldTouchSession(lastActiveAt: Date, now: Date): boolean {
  return now.getTime() - lastActiveAt.getTime() > TOUCH_AFTER_MS;
}

export type ParsedUserAgent = {
  browser: string;
  os: string;
  device: 'desktop' | 'mobile' | 'tablet' | 'unknown';
};

const BROWSERS: [RegExp, string][] = [
  [/Edg(A|iOS)?\//, 'Edge'],
  [/OPR\/|Opera/, 'Opera'],
  [/SamsungBrowser\//, 'Samsung Internet'],
  [/Firefox\/|FxiOS\//, 'Firefox'],
  [/Chrome\/|CriOS\//, 'Chrome'],
  [/Safari\//, 'Safari'],
];

const SYSTEMS: [RegExp, string][] = [
  [/iPad/, 'iPadOS'],
  [/iPhone|iPod/, 'iOS'],
  [/Android/, 'Android'],
  [/Windows/, 'Windows'],
  [/Mac OS X|Macintosh/, 'macOS'],
  [/CrOS/, 'ChromeOS'],
  [/Linux/, 'Linux'],
];

/** Small, dependency-free user-agent summary for the Sessions page. */
export function parseUserAgent(ua: string | null | undefined): ParsedUserAgent {
  if (!ua) return { browser: 'Unknown', os: 'Unknown', device: 'unknown' };
  const browser = BROWSERS.find(([pattern]) => pattern.test(ua))?.[1] ?? 'Unknown';
  const os = SYSTEMS.find(([pattern]) => pattern.test(ua))?.[1] ?? 'Unknown';
  let device: ParsedUserAgent['device'] = 'desktop';
  if (/iPad|Tablet/.test(ua) || (/Android/.test(ua) && !/Mobile/.test(ua))) device = 'tablet';
  else if (/Mobi|iPhone|iPod/.test(ua)) device = 'mobile';
  else if (os === 'Unknown' && browser === 'Unknown') device = 'unknown';
  return { browser, os, device };
}
