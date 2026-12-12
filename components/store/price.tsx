import { formatINR } from '@/lib/format';
import { discountPercent } from '@/lib/pricing';
import { cn } from '@/lib/utils';

/** Price, struck MRP and green "% off" — the card's memorable element. */
export function Price({
  pricePaise,
  mrpPaise,
  size = 'card',
}: {
  pricePaise: number;
  mrpPaise: number;
  size?: 'card' | 'page';
}) {
  const off = discountPercent(mrpPaise, pricePaise);
  return (
    <p className={cn('flex flex-wrap items-baseline gap-x-2 tabular-nums', size === 'page' ? 'text-base' : 'text-sm')}>
      <span className={cn('font-semibold text-foreground', size === 'page' ? 'text-3xl' : 'text-base')}>
        {formatINR(pricePaise)}
      </span>
      {off > 0 ? (
        <>
          <span className="text-muted-foreground line-through">{formatINR(mrpPaise)}</span>
          <span className="font-semibold text-[var(--deal)]">{off}% off</span>
        </>
      ) : null}
    </p>
  );
}
