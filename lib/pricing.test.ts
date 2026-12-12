import { describe, expect, it } from 'vitest';
import { computeTotals, discountPercent } from './pricing';

const cod = { enabled: true, maxOrderPaise: 300000, extraFeePaise: 3500 };
const noDiscount = { enabled: false, percent: 0 };

describe('discountPercent', () => {
  it('rounds the saving to a whole percent', () => {
    expect(discountPercent(199900, 149900)).toBe(25);
    expect(discountPercent(149900, 99900)).toBe(33);
  });

  it('is 0 without a real discount', () => {
    expect(discountPercent(99900, 99900)).toBe(0);
    expect(discountPercent(0, 0)).toBe(0);
    expect(discountPercent(50000, 60000)).toBe(0);
  });
});

describe('computeTotals', () => {
  const lines = [
    { unitPricePaise: 149900, quantity: 1 },
    { unitPricePaise: 99900, quantity: 2 },
  ];

  it('adds the COD fee and allows COD under the limit', () => {
    expect(computeTotals({ lines, paymentMethod: 'cod', cod, prepaidDiscount: noDiscount })).toEqual({
      subtotalPaise: 349700,
      discountPaise: 0,
      shippingPaise: 0,
      codFeePaise: 3500,
      totalPaise: 353200,
      codAllowed: false,
      codBlockedReason: 'Cash on delivery is available for orders up to ₹3,000.',
    });
  });

  it('allows COD for smaller orders', () => {
    const totals = computeTotals({ lines: [lines[0]], paymentMethod: 'cod', cod, prepaidDiscount: noDiscount });
    expect(totals).toMatchObject({ totalPaise: 153400, codAllowed: true, codBlockedReason: null });
  });

  it('blocks COD when it is switched off', () => {
    const totals = computeTotals({
      lines: [lines[0]],
      paymentMethod: 'cod',
      cod: { ...cod, enabled: false },
      prepaidDiscount: noDiscount,
    });
    expect(totals.codBlockedReason).toBe('Cash on delivery isn’t available right now.');
  });

  it('gives the online discount in whole rupees and no COD fee', () => {
    const totals = computeTotals({
      lines: [lines[0]],
      paymentMethod: 'prepaid',
      cod,
      prepaidDiscount: { enabled: true, percent: 5 },
    });
    expect(totals).toMatchObject({ subtotalPaise: 149900, discountPaise: 7400, codFeePaise: 0, totalPaise: 142500 });
  });
});
