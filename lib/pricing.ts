import { formatINR } from '@/lib/format';

/** Whole-percent saving of the selling price against the MRP (0 when there is none). */
export function discountPercent(mrpPaise: number, pricePaise: number): number {
  if (mrpPaise <= 0 || pricePaise >= mrpPaise) return 0;
  return Math.round(((mrpPaise - pricePaise) / mrpPaise) * 100);
}

export type PricedLine = { unitPricePaise: number; quantity: number };

export type OrderTotals = {
  subtotalPaise: number;
  discountPaise: number;
  shippingPaise: 0;
  codFeePaise: number;
  totalPaise: number;
  codAllowed: boolean;
  codBlockedReason: string | null;
};

/**
 * Order totals from today's line prices and the Store settings: delivery is free, COD adds its
 * fee and has an upper limit, paying online can earn a discount (whole rupees, rounded down).
 */
export function computeTotals(input: {
  lines: PricedLine[];
  paymentMethod: 'prepaid' | 'cod';
  cod: { enabled: boolean; maxOrderPaise: number; extraFeePaise: number };
  prepaidDiscount: { enabled: boolean; percent: number };
}): OrderTotals {
  const subtotalPaise = input.lines.reduce((sum, line) => sum + line.unitPricePaise * line.quantity, 0);
  const codTotal = subtotalPaise + input.cod.extraFeePaise;
  let codBlockedReason: string | null = null;
  if (!input.cod.enabled) codBlockedReason = 'Cash on delivery isn’t available right now.';
  else if (codTotal > input.cod.maxOrderPaise) {
    codBlockedReason = `Cash on delivery is available for orders up to ${formatINR(input.cod.maxOrderPaise)}.`;
  }

  const isCod = input.paymentMethod === 'cod';
  const discountPaise =
    !isCod && input.prepaidDiscount.enabled
      ? Math.floor((subtotalPaise * input.prepaidDiscount.percent) / 100 / 100) * 100
      : 0;
  const codFeePaise = isCod ? input.cod.extraFeePaise : 0;
  return {
    subtotalPaise,
    discountPaise,
    shippingPaise: 0,
    codFeePaise,
    totalPaise: subtotalPaise - discountPaise + codFeePaise,
    codAllowed: codBlockedReason === null,
    codBlockedReason,
  };
}
