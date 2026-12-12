import { describe, expect, it } from 'vitest';
import { digitsOnly, formatDateTime, formatINR, formatIp } from './format';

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

describe('formatIp', () => {
  it('compresses expanded IPv6', () => {
    expect(formatIp('0000:0000:0000:0000:0000:0000:0000:0001')).toBe('::1');
    expect(formatIp('2401:4900:0000:0000:0abc:0000:0000:0001')).toBe('2401:4900::abc:0:0:1');
  });

  it('shows IPv4-mapped addresses as IPv4', () => {
    expect(formatIp('::ffff:49.204.10.2')).toBe('49.204.10.2');
  });

  it('leaves IPv4 and empty values alone', () => {
    expect(formatIp('49.204.10.2')).toBe('49.204.10.2');
    expect(formatIp('')).toBe('—');
    expect(formatIp(null)).toBe('—');
  });
});
