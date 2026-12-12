'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { toast } from 'sonner';
import { useCart } from '@/components/store/cart/cart-provider';
import { PurchasePanel, type PurchaseVariant } from './purchase-panel';

export function ProductPurchase(props: {
  productId: string;
  variants: PurchaseVariant[];
  mrpPaise: number;
  basePricePaise: number;
  sizeChart?: React.ReactNode;
}) {
  const router = useRouter();
  const cart = useCart();
  const [pending, startTransition] = useTransition();

  return (
    <PurchasePanel
      variants={props.variants}
      mrpPaise={props.mrpPaise}
      basePricePaise={props.basePricePaise}
      sizeChart={props.sizeChart}
      pending={pending}
      onAdd={(variant) =>
        startTransition(async () => {
          const result = await cart.add(variant.id, 1);
          if (!result.ok) return void toast.error(result.error);
          toast.success(
            result.capped
              ? `Only ${result.quantity} available in size ${variant.size}. Your cart has them all.`
              : `Added size ${variant.size} to your cart`,
            {
              action: { label: 'View cart', onClick: () => router.push('/cart') },
            },
          );
        })
      }
      onBuyNow={(variant) => {
        const checkout = `/checkout?buy=${variant.id}`;
        router.push(cart.signedIn ? checkout : `/login?next=${encodeURIComponent(checkout)}`);
      }}
    />
  );
}
