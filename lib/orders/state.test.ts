import { describe, expect, it } from 'vitest';
import { orderStatus } from '@/lib/db/schema/orders';
import { canTransition, ORDER_TRANSITIONS, STATUS_GROUPS, STATUS_LABELS } from './state';

const ALL = orderStatus.enumValues;

describe('ORDER_TRANSITIONS', () => {
  it('has an entry and a label for every status', () => {
    expect(Object.keys(ORDER_TRANSITIONS).sort()).toEqual([...ALL].sort());
    expect(Object.keys(STATUS_LABELS).sort()).toEqual([...ALL].sort());
  });

  it('allows exactly the spec transitions', () => {
    expect(ORDER_TRANSITIONS).toEqual({
      pending_payment: ['confirmed', 'payment_failed', 'cancelled'],
      payment_failed: ['pending_payment', 'cancelled'],
      confirmed: ['packed', 'cancelled'],
      packed: ['shipped', 'cancelled'],
      shipped: ['in_transit', 'out_for_delivery', 'delivered', 'rto_initiated'],
      in_transit: ['out_for_delivery', 'delivered', 'rto_initiated'],
      out_for_delivery: ['delivered', 'in_transit', 'rto_initiated'],
      delivered: ['returned'],
      rto_initiated: ['rto_delivered'],
      cancelled: [],
      rto_delivered: [],
      returned: [],
    });
  });
});

describe('canTransition', () => {
  it('allows every listed pair', () => {
    for (const [from, targets] of Object.entries(ORDER_TRANSITIONS)) {
      for (const to of targets) expect(canTransition(from as never, to)).toBe(true);
    }
  });

  it('blocks going backwards or leaving terminal states', () => {
    expect(canTransition('delivered', 'packed')).toBe(false);
    expect(canTransition('cancelled', 'confirmed')).toBe(false);
    expect(canTransition('packed', 'delivered')).toBe(false);
    expect(canTransition('confirmed', 'confirmed')).toBe(false);
  });
});

describe('STATUS_GROUPS', () => {
  it('puts every status in at least one admin tab', () => {
    const grouped = new Set(Object.values(STATUS_GROUPS).flat());
    for (const status of ALL) expect(grouped.has(status)).toBe(true);
  });

  it('has the spec tabs in order', () => {
    expect(Object.keys(STATUS_GROUPS)).toEqual([
      'new',
      'to_pack',
      'shipped',
      'delivered',
      'returns',
      'rto',
      'cancelled',
    ]);
  });
});
