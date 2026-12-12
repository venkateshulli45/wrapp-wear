'use server';

import { toActionError } from '@/lib/actions';
import type { ActionResult } from '@/lib/action-result';
import {
  addToCartCore,
  type CartItemInput,
  type CartLine,
  cartCount,
  describeLines,
  mergeGuestCartCore,
  setCartQuantityCore,
} from '@/lib/cart/core';
import { runCustomerAction } from '@/lib/store-actions';
import { toggleWishlistCore } from '@/lib/wishlist/core';

const clean = (items: CartItemInput[]) =>
  items
    .filter((item) => typeof item?.variantId === 'string' && Number.isFinite(item?.quantity))
    .slice(0, 50)
    .map((item) => ({ variantId: item.variantId, quantity: Math.max(1, Math.min(10, Math.floor(item.quantity))) }));

export async function addToCart(input: CartItemInput) {
  return runCustomerAction(async (customer) => ({
    ...(await addToCartCore(customer.id, input)),
    count: await cartCount(customer.id),
  }));
}

export async function setCartQuantity(input: CartItemInput) {
  return runCustomerAction(async (customer) => ({
    ...(await setCartQuantityCore(customer.id, input)),
    count: await cartCount(customer.id),
  }));
}

export async function mergeGuestCart(items: CartItemInput[]) {
  return runCustomerAction(async (customer) => {
    await mergeGuestCartCore(customer.id, clean(items));
    return { count: await cartCount(customer.id) };
  });
}

/** Prices and stock for a guest's browser cart (no account needed). */
export async function describeGuestCart(items: CartItemInput[]): Promise<ActionResult<CartLine[]>> {
  try {
    return { ok: true, data: await describeLines(clean(items)) };
  } catch (error) {
    return { ok: false, error: toActionError(error) };
  }
}

export async function toggleWishlist(input: { productId: string }) {
  return runCustomerAction((customer) => toggleWishlistCore(customer.id, input.productId));
}
