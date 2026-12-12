import { describe, expect, it } from 'vitest';
import { formatOrderNumber } from './number';

describe('formatOrderNumber', () => {
  it('zero-pads to 6 digits', () => {
    expect(formatOrderNumber(2026, 123)).toBe('WW-2026-000123');
    expect(formatOrderNumber(2026, 1)).toBe('WW-2026-000001');
  });

  it('never truncates longer sequences', () => {
    expect(formatOrderNumber(2027, 1234567)).toBe('WW-2027-1234567');
  });
});
