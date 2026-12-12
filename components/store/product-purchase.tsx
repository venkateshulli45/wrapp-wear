'use client';

import { PurchasePanel, type PurchaseVariant } from './purchase-panel';

/** Connects the purchase panel to the cart (wired up with the cart). */
export function ProductPurchase(props: {
  productId: string;
  variants: PurchaseVariant[];
  mrpPaise: number;
  basePricePaise: number;
  sizeChart?: React.ReactNode;
}) {
  return (
    <PurchasePanel
      variants={props.variants}
      mrpPaise={props.mrpPaise}
      basePricePaise={props.basePricePaise}
      sizeChart={props.sizeChart}
    />
  );
}
