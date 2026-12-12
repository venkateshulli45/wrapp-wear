'use client';

import { useState } from 'react';
import { Price } from '@/components/store/price';
import { cn } from '@/lib/utils';

export type PurchaseVariant = { id: string; size: string; stockQty: number; pricePaise: number };

/**
 * Size picker plus Add to cart / Buy now. Sold-out sizes are disabled; a size must be chosen
 * before buying (brief). On phones the buttons stick to the bottom of the screen.
 */
export function PurchasePanel({
  variants,
  mrpPaise,
  basePricePaise,
  sizeChart,
  onAdd,
  onBuyNow,
  pending,
}: {
  variants: PurchaseVariant[];
  mrpPaise: number;
  basePricePaise: number;
  sizeChart?: React.ReactNode;
  onAdd?: (variant: PurchaseVariant) => void;
  onBuyNow?: (variant: PurchaseVariant) => void;
  pending?: boolean;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [nudge, setNudge] = useState(false);
  const selected = variants.find((variant) => variant.id === selectedId) ?? null;
  const allSoldOut = variants.every((variant) => variant.stockQty <= 0);

  function run(handler?: (variant: PurchaseVariant) => void) {
    if (!selected) {
      setNudge(true);
      return;
    }
    handler?.(selected);
  }

  return (
    <div className="grid gap-5">
      <div>
        <Price pricePaise={selected?.pricePaise ?? basePricePaise} mrpPaise={mrpPaise} size="page" />
        <p className="mt-1 text-muted-foreground text-xs">Inclusive of all taxes. Free delivery.</p>
      </div>

      <fieldset>
        <div className="mb-2 flex items-center justify-between">
          <legend className="font-medium text-sm">Select size</legend>
          {sizeChart}
        </div>
        <div className="flex flex-wrap gap-2">
          {variants.map((variant) => {
            const soldOut = variant.stockQty <= 0;
            return (
              <button
                key={variant.id}
                type="button"
                disabled={soldOut}
                aria-pressed={variant.id === selectedId}
                aria-label={soldOut ? `${variant.size}, sold out` : `Size ${variant.size}`}
                onClick={() => {
                  setSelectedId(variant.id);
                  setNudge(false);
                }}
                className={cn(
                  'min-w-12 rounded-md border px-3 py-2 font-medium text-sm transition-colors',
                  variant.id === selectedId
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'hover:border-primary',
                  soldOut && 'cursor-not-allowed border-dashed text-muted-foreground line-through hover:border-border',
                )}
              >
                {variant.size}
              </button>
            );
          })}
        </div>
        {selected && selected.stockQty <= 3 ? (
          <p className="mt-2 font-medium text-destructive text-sm">
            Only {selected.stockQty} left in size {selected.size}
          </p>
        ) : null}
        {nudge ? (
          <p role="alert" className="mt-2 text-destructive text-sm">
            Choose a size first.
          </p>
        ) : null}
      </fieldset>

      <div className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-2 gap-2 border-t bg-white p-3 md:static md:border-0 md:p-0">
        <button
          type="button"
          disabled={allSoldOut || pending}
          onClick={() => run(onAdd)}
          className="h-12 rounded-md border-2 border-primary font-semibold text-primary disabled:opacity-50"
        >
          {allSoldOut ? 'Sold out' : 'Add to cart'}
        </button>
        <button
          type="button"
          disabled={allSoldOut || pending}
          onClick={() => run(onBuyNow)}
          className="h-12 rounded-md bg-[var(--buy)] font-semibold text-[var(--buy-foreground)] disabled:opacity-50"
        >
          Buy now
        </button>
      </div>
    </div>
  );
}
