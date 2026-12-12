import { describe, expect, it } from 'vitest';
import { parseOrderFilters } from './filters';

describe('parseOrderFilters', () => {
  it('drops invalid values and clamps the page', () => {
    expect(parseOrderFilters({ group: 'shipped', page: '0', zone: 'C', q: ' WW-2026 ' })).toEqual({
      group: 'shipped',
      page: 1,
      q: 'WW-2026',
    });
  });

  it('defaults to the New tab', () => {
    expect(parseOrderFilters({})).toEqual({ group: 'new', page: 1 });
  });

  it('accepts every filter', () => {
    expect(
      parseOrderFilters({
        group: 'all',
        page: '3',
        paymentMethod: 'cod',
        paymentStatus: 'cod_pending',
        zone: 'B',
        district: 'East Godavari',
        from: '2026-12-01',
        to: '2026-12-12',
      }),
    ).toEqual({
      group: 'all',
      page: 3,
      paymentMethod: 'cod',
      paymentStatus: 'cod_pending',
      zone: 'B',
      district: 'East Godavari',
      from: new Date('2026-11-30T18:30:00.000Z'),
      to: new Date('2026-12-12T18:29:59.999Z'),
    });
  });

  it('ignores bad dates and unknown enums', () => {
    expect(
      parseOrderFilters({ from: '12/01/2026', paymentMethod: 'cash', paymentStatus: 'maybe', group: 'x' }),
    ).toEqual({
      group: 'new',
      page: 1,
    });
  });

  it('takes the first of repeated params', () => {
    expect(parseOrderFilters({ group: ['rto', 'new'] }).group).toBe('rto');
  });
});
