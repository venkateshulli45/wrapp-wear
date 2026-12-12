import type { OrderStatus } from '@/lib/orders/state';

/** The five steps a shopper sees on My orders and Track Order. */
export const CUSTOMER_STEPS = ['Ordered', 'Packed', 'Shipped', 'Out for delivery', 'Delivered'] as const;

const STEP: Partial<Record<OrderStatus, number>> = {
  pending_payment: 0,
  confirmed: 0,
  packed: 1,
  shipped: 2,
  in_transit: 2,
  out_for_delivery: 3,
  delivered: 4,
  returned: 4,
};

const NOTICES: Partial<Record<OrderStatus, string>> = {
  pending_payment: 'Waiting for your payment.',
  payment_failed: 'The payment didn’t go through.',
  cancelled: 'This order was cancelled.',
  rto_initiated: 'Delivery didn’t work out, so the parcel is coming back to us.',
  rto_delivered: 'The parcel came back to us after delivery didn’t work out.',
  returned: 'You returned this order.',
};

export function customerProgress(status: OrderStatus): { step: number; notice: string | null } {
  return { step: STEP[status] ?? 0, notice: NOTICES[status] ?? null };
}
