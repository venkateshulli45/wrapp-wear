'use server';

import { type AddressInput, deleteAddressCore, saveAddressCore } from '@/lib/addresses/core';
import { runCustomerAction } from '@/lib/store-actions';

export async function saveAddress(input: AddressInput & { id?: string }) {
  return runCustomerAction((customer) => saveAddressCore(customer.id, input));
}

export async function deleteAddress(input: { id: string }) {
  return runCustomerAction((customer) => deleteAddressCore(customer.id, input.id));
}
