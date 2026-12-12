import { describe, expect, it } from 'vitest';
import { paiseToRupeesInput, rupeesToPaise } from './money';

describe('rupeesToPaise', () => {
  it('reads rupee amounts typed by staff', () => {
    expect(rupeesToPaise('1499')).toBe(149900);
    expect(rupeesToPaise('1,499.50')).toBe(149950);
    expect(rupeesToPaise(' ₹3,000 ')).toBe(300000);
    expect(rupeesToPaise('0')).toBe(0);
  });

  it('rounds to the nearest paisa', () => {
    expect(rupeesToPaise('10.005')).toBe(1001);
  });

  it('returns null for anything that is not an amount', () => {
    expect(rupeesToPaise('')).toBeNull();
    expect(rupeesToPaise('abc')).toBeNull();
    expect(rupeesToPaise('-5')).toBeNull();
    expect(rupeesToPaise('1.2.3')).toBeNull();
  });
});

describe('paiseToRupeesInput', () => {
  it('formats for an input box', () => {
    expect(paiseToRupeesInput(500000)).toBe('5000');
    expect(paiseToRupeesInput(149950)).toBe('1499.50');
  });
});
