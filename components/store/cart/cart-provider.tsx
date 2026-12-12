'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { addToCart, describeGuestCart, mergeGuestCart, setCartQuantity } from '@/app/(store)/cart/actions';
import type { CartItemInput } from '@/lib/cart/core';

const GUEST_KEY = 'ww-cart';

export function readGuestCart(): CartItemInput[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(GUEST_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((item) => typeof item?.variantId === 'string') : [];
  } catch {
    return [];
  }
}

function writeGuestCart(items: CartItemInput[]) {
  localStorage.setItem(GUEST_KEY, JSON.stringify(items));
}

/** Moves a guest's browser cart into their account right after they sign in. */
export async function mergeGuestCartAfterSignIn() {
  const items = readGuestCart();
  if (items.length === 0) return;
  const result = await mergeGuestCart(items);
  if (result.ok) localStorage.removeItem(GUEST_KEY);
}

type Outcome = { ok: true; quantity: number; capped: boolean } | { ok: false; error: string };

type CartContextValue = {
  signedIn: boolean;
  count: number;
  add: (variantId: string, quantity?: number) => Promise<Outcome>;
  setQuantity: (variantId: string, quantity: number) => Promise<Outcome>;
  /** After an order is placed from the cart, which empties it. */
  clear: () => void;
};

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({
  signedIn,
  initialCount,
  children,
}: {
  signedIn: boolean;
  initialCount: number;
  children: React.ReactNode;
}) {
  const [count, setCount] = useState(initialCount);

  useEffect(() => {
    if (signedIn) setCount(initialCount);
    else setCount(readGuestCart().reduce((sum, item) => sum + item.quantity, 0));
  }, [signedIn, initialCount]);

  const guestUpdate = useCallback(
    async (variantId: string, nextQuantity: (current: number) => number): Promise<Outcome> => {
      const items = readGuestCart();
      const current = items.find((item) => item.variantId === variantId)?.quantity ?? 0;
      const desired = nextQuantity(current);
      let quantity = 0;
      let capped = false;
      if (desired > 0) {
        const result = await describeGuestCart([{ variantId, quantity: desired }]);
        const line = result.ok ? result.data[0] : undefined;
        if (!line || !line.available)
          return {
            ok: false,
            error: line?.problem === 'Sold out' ? 'This size is sold out.' : 'This product isn’t available any more.',
          };
        quantity = Math.min(desired, 10, line.stockQty);
        capped = quantity < desired;
      }
      const next = items.filter((item) => item.variantId !== variantId);
      if (quantity > 0) next.push({ variantId, quantity });
      writeGuestCart(next);
      setCount(next.reduce((sum, item) => sum + item.quantity, 0));
      return { ok: true, quantity, capped };
    },
    [],
  );

  const value = useMemo<CartContextValue>(
    () => ({
      signedIn,
      count,
      add: async (variantId, quantity = 1) => {
        if (!signedIn) return guestUpdate(variantId, (current) => current + quantity);
        const result = await addToCart({ variantId, quantity });
        if (!result.ok) return result;
        setCount(result.data.count);
        return { ok: true, quantity: result.data.quantity, capped: result.data.capped };
      },
      clear: () => setCount(0),
      setQuantity: async (variantId, quantity) => {
        if (!signedIn) return guestUpdate(variantId, () => quantity);
        const result = await setCartQuantity({ variantId, quantity });
        if (!result.ok) return result;
        setCount(result.data.count);
        return { ok: true, quantity: result.data.quantity, capped: result.data.quantity < quantity };
      },
    }),
    [signedIn, count, guestUpdate],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const value = useContext(CartContext);
  if (!value) throw new Error('useCart must be used inside <CartProvider>');
  return value;
}
