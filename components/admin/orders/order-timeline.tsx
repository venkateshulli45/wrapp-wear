import { formatDateTime } from '@/lib/format';
import type { TimelineEntry } from '@/lib/orders/timeline';
import { cn } from '@/lib/utils';

const SOURCE_LABELS: Record<string, string> = {
  admin: 'Staff',
  customer: 'Customer',
  system: 'Automatic',
  cashfree: 'Cashfree',
  delhivery: 'Delhivery',
};

const MARKERS: Record<TimelineEntry['kind'], string> = {
  status: 'bg-primary ring-4 ring-accent',
  scan: 'border-2 border-primary bg-card',
  payment: 'bg-[var(--warning)] ring-4 ring-[var(--warning-soft)]',
  refund: 'bg-destructive ring-4 ring-[var(--danger-soft)]',
};

/**
 * The order's journey drawn as a route: one line from today back to the order being
 * placed, with a stop for every status change, courier scan, payment and refund.
 */
export function OrderTimeline({ entries, placedAt }: { entries: TimelineEntry[]; placedAt: Date }) {
  const stops = [...entries, { at: placedAt, kind: 'status' as const, title: 'Order placed', source: 'customer' }];
  return (
    <ol className="relative grid gap-0">
      {stops.map((entry, index) => {
        const last = index === stops.length - 1;
        return (
          <li
            key={`${entry.kind}-${entry.at.getTime()}-${index}`}
            className="relative grid grid-cols-[1.5rem_minmax(0,1fr)] gap-3 pb-5 last:pb-0"
          >
            <span aria-hidden className="relative flex justify-center">
              {!last ? <span className="absolute top-3 bottom-[-1.25rem] w-0.5 bg-primary/25" /> : null}
              <span
                className={cn('relative mt-1.5 size-2.5 rounded-full', MARKERS[entry.kind], index === 0 && 'size-3')}
              />
            </span>
            <div className="min-w-0">
              <p className={cn('text-sm', index === 0 ? 'font-semibold' : 'font-medium')}>{entry.title}</p>
              {'detail' in entry && entry.detail ? (
                <p className="text-muted-foreground text-sm">{entry.detail}</p>
              ) : null}
              <p className="mt-0.5 text-muted-foreground text-xs">
                {formatDateTime(entry.at)}
                {', '}
                {'actorName' in entry && entry.actorName
                  ? `by ${entry.actorName}`
                  : (SOURCE_LABELS[entry.source] ?? entry.source)}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
