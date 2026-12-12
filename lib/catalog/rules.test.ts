import { describe, expect, it } from 'vitest';
import { publishProblems, slugify } from './rules';

describe('slugify', () => {
  it('makes URL-friendly slugs', () => {
    expect(slugify('Coastal Linen Shirt — Blue!')).toBe('coastal-linen-shirt-blue');
    expect(slugify('  Araku  Kurti  ')).toBe('araku-kurti');
    expect(slugify('a'.repeat(120))).toHaveLength(80);
  });
});

describe('publishProblems', () => {
  it('lists everything missing', () => {
    expect(publishProblems({ imageCount: 0, pricePaise: 0, mrpPaise: 0, description: ' ', variants: [] })).toEqual([
      'Add at least one photo.',
      'Set a selling price.',
      'Write a description.',
      'Add stock for at least one size.',
    ]);
  });

  it('catches a price above the MRP and sizes with no stock', () => {
    expect(
      publishProblems({
        imageCount: 1,
        pricePaise: 160000,
        mrpPaise: 150000,
        description: 'Linen',
        variants: [
          { isActive: true, stockQty: 0 },
          { isActive: false, stockQty: 5 },
        ],
      }),
    ).toEqual(['The selling price can’t be more than the MRP.', 'Add stock for at least one size.']);
  });

  it('is empty for a complete product', () => {
    expect(
      publishProblems({
        imageCount: 2,
        pricePaise: 149900,
        mrpPaise: 199900,
        description: 'Linen shirt',
        variants: [{ isActive: true, stockQty: 3 }],
      }),
    ).toEqual([]);
  });
});
