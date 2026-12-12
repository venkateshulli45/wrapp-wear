'use server';

import { cancelOwnOrderCore } from '@/lib/customers/orders';
import { runCustomerAction } from '@/lib/store-actions';

export async function cancelOwnOrder(input: { orderNumber: string; reason: string }) {
  return runCustomerAction((customer) => cancelOwnOrderCore(customer.id, input));
}
