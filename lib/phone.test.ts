import { describe, expect, it } from 'vitest';
import { normalizeIndianMobile } from './phone';

describe('normalizeIndianMobile', () => {
  it('accepts the usual ways of writing a mobile number', () => {
    for (const input of ['9848012345', '+91 98480 12345', '09848012345', '919848012345', '+91-98480-12345']) {
      expect(normalizeIndianMobile(input)).toBe('+919848012345');
    }
  });

  it('rejects numbers that are not Indian mobiles', () => {
    expect(normalizeIndianMobile('5848012345')).toBeNull();
    expect(normalizeIndianMobile('98480')).toBeNull();
    expect(normalizeIndianMobile('98480123456')).toBeNull();
    expect(normalizeIndianMobile('')).toBeNull();
  });
});
