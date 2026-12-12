'use server';

import { runAction } from '@/lib/actions';
import type { Carrier } from '@/lib/db/schema';
import { addOrderNoteCore, bulkMarkPackedCore, changeOrderStatusCore } from '@/lib/orders/manage';
import type { OrderStatus } from '@/lib/orders/state';

export async function changeOrderStatus(input: {
  orderId: string;
  to: OrderStatus;
  expectedFrom: OrderStatus;
  note?: string;
  carrier?: Carrier;
  awb?: string;
}) {
  return runAction('orders:update', (ctx) => changeOrderStatusCore(ctx, input));
}

export async function bulkMarkPacked(input: { orderIds: string[] }) {
  return runAction('orders:update', (ctx) => bulkMarkPackedCore(ctx, input));
}

export async function addOrderNote(input: { orderId: string; note: string }) {
  return runAction('orders:update', (ctx) => addOrderNoteCore(ctx, input));
}
