import { describe, expect, it } from 'vitest';
import { digitsOnly, formatDateTime, formatINR } from './format';

describe('formatINR', () => {
  it('uses Indian grouping and drops zero paise', () => {
    expect(formatINR(149900)).toBe('₹1,499');
    expect(formatINR(1234567800)).toBe('₹1,23,45,678');
    expect(formatINR(0)).toBe('₹0');
  });

  it('keeps paise when present', () => {
    expect(formatINR(3452)).toBe('₹34.52');
  });
});

describe('formatDateTime', () => {
  it('shows India time', () => {
    expect(formatDateTime(new Date('2026-12-12T04:30:00Z'))).toBe('12 Dec 2026, 10:00 am');
  });
});

describe('digitsOnly', () => {
  it('strips everything but digits', () => {
    expect(digitsOnly('+91 98480 12345')).toBe('919848012345');
  });
});
