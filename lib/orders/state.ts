import type { OrderStatus } from '@/lib/db/schema/orders';

/**
 * Order state machine (spec §2 "Order status state machine"). Pure and client-safe.
 * Only lib/orders/transition.ts writes order.status, and only along these edges.
 */

export type { OrderStatus };

export const ORDER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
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
};

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return ORDER_TRANSITIONS[from].includes(to);
}

export const STATUS_LABELS: Record<OrderStatus, string> = {
  pending_payment: 'Awaiting payment',
  payment_failed: 'Payment failed',
  confirmed: 'Confirmed',
  packed: 'Packed',
  shipped: 'Shipped',
  in_transit: 'In transit',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  rto_initiated: 'Returning to shop (RTO)',
  rto_delivered: 'Returned to shop (RTO)',
  returned: 'Returned',
};

/** Admin order-tracking tabs. "Returns" also includes orders with an open return request. */
export const STATUS_GROUPS = {
  new: ['pending_payment', 'confirmed'],
  to_pack: ['confirmed'],
  shipped: ['packed', 'shipped', 'in_transit', 'out_for_delivery'],
  delivered: ['delivered'],
  returns: ['returned'],
  rto: ['rto_initiated', 'rto_delivered'],
  cancelled: ['cancelled', 'payment_failed'],
} as const satisfies Record<string, readonly OrderStatus[]>;

export type StatusGroup = keyof typeof STATUS_GROUPS;
export const STATUS_GROUP_KEYS = Object.keys(STATUS_GROUPS) as StatusGroup[];

export const STATUS_GROUP_LABELS: Record<StatusGroup, string> = {
  new: 'New',
  to_pack: 'To pack',
  shipped: 'Shipped',
  delivered: 'Delivered',
  returns: 'Returns',
  rto: 'RTO',
  cancelled: 'Cancelled',
};

/** Transitions staff may trigger by hand; the rest come from Cashfree/Delhivery events. */
export const MANUAL_TRANSITIONS: Partial<Record<OrderStatus, readonly OrderStatus[]>> = {
  pending_payment: ['confirmed', 'cancelled'],
  confirmed: ['packed', 'cancelled'],
  packed: ['shipped', 'cancelled'],
};
