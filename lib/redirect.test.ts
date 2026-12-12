import { describe, expect, it } from 'vitest';
import { safeRedirect } from './redirect';

describe('safeRedirect', () => {
  it('allows same-site paths', () => {
    expect(safeRedirect('/account/settings?tab=1')).toBe('/account/settings?tab=1');
  });

  it.each([
    null,
    undefined,
    '',
    'https://evil.com',
    '//evil.com',
    '/\\evil.com',
    // Browsers drop tabs and newlines in URLs, so these become //evil.com.
    '/\t/evil.com',
    '/\n/evil.com',
    '/\r\n/evil.com',
    '\t//evil.com',
    '/./\\evil.com',
    'dashboard',
  ])('falls back for %j', (value) => {
    expect(safeRedirect(value)).toBe('/dashboard');
  });
});
