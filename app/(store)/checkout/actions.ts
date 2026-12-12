'use server';

import { type OrderSource, placeOrderCore } from '@/lib/checkout/place-order';
import { switchToCodCore } from '@/lib/checkout/switch-to-cod';
import { startOnlinePaymentCore } from '@/lib/payments/confirm';
import { runCustomerAction } from '@/lib/store-actions';

export async function placeOrder(input: { addressId: string; paymentMethod: 'cod' | 'prepaid'; source: OrderSource }) {
  return runCustomerAction(async (customer) => {
    const placed = await placeOrderCore(customer.id, {
      addressId: input.addressId,
      paymentMethod: input.paymentMethod === 'prepaid' ? 'prepaid' : 'cod',
      source: input.source.kind === 'buy_now' ? input.source : { kind: 'cart' },
    });
    return { orderNumber: placed.orderNumber, status: placed.status };
  });
}

export async function startOnlinePayment(input: { orderNumber: string }) {
  return runCustomerAction((customer) => startOnlinePaymentCore(customer, input.orderNumber));
}

export async function switchToCod(input: { orderNumber: string }) {
  return runCustomerAction((customer) => switchToCodCore(customer.id, input.orderNumber));
}
