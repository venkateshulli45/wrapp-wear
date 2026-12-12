import { describe, expect, it } from 'vitest';
import { CUSTOMER_STEPS, customerProgress } from './progress';

describe('customerProgress', () => {
  it('maps order statuses to the steps customers see', () => {
    expect(CUSTOMER_STEPS).toEqual(['Ordered', 'Packed', 'Shipped', 'Out for delivery', 'Delivered']);
    expect(customerProgress('confirmed')).toEqual({ step: 0, notice: null });
    expect(customerProgress('packed')).toEqual({ step: 1, notice: null });
    expect(customerProgress('in_transit')).toEqual({ step: 2, notice: null });
    expect(customerProgress('out_for_delivery')).toEqual({ step: 3, notice: null });
    expect(customerProgress('delivered')).toEqual({ step: 4, notice: null });
  });

  it('explains orders that left the normal path', () => {
    expect(customerProgress('pending_payment').notice).toBe('Waiting for your payment.');
    expect(customerProgress('cancelled').notice).toBe('This order was cancelled.');
    expect(customerProgress('rto_initiated').notice).toBe(
      'Delivery didn’t work out, so the parcel is coming back to us.',
    );
    expect(customerProgress('returned').notice).toBe('You returned this order.');
  });
});
