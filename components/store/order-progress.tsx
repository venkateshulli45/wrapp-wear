import { Check } from 'lucide-react';
import { CUSTOMER_STEPS, customerProgress } from '@/lib/customers/progress';
import { formatDateTime } from '@/lib/format';
import type { OrderStatus } from '@/lib/orders/state';
import { cn } from '@/lib/utils';

/** Ordered → Packed → Shipped → Out for delivery → Delivered, with a note for anything unusual. */
export function OrderProgress({
  status,
  history,
}: {
  status: OrderStatus;
  history: { toStatus: OrderStatus; createdAt: Date }[];
}) {
  const { step, notice } = customerProgress(status);
  const offPath = notice !== null && status !== 'pending_payment';
  const when = (index: number) => {
    const reached = history.filter(
      (h) => customerProgress(h.toStatus).step === index && !customerProgress(h.toStatus).notice,
    );
    return reached[0]?.createdAt;
  };

  return (
    <div>
      {notice ? (
        <p
          role="status"
          className={cn('mb-4 rounded-md px-3 py-2 text-sm', offPath ? 'bg-muted' : 'bg-accent text-accent-foreground')}
        >
          {notice}
        </p>
      ) : null}
      {offPath ? null : (
        <ol className="grid grid-cols-5 gap-1">
          {CUSTOMER_STEPS.map((label, index) => {
            const done = index <= step && status !== 'pending_payment';
            const at = when(index);
            return (
              <li key={label} className="flex flex-col items-center text-center">
                <span className="relative flex w-full items-center justify-center">
                  {index > 0 ? (
                    <span
                      className={cn(
                        'absolute top-1/2 right-1/2 left-[-50%] h-0.5',
                        index <= step ? 'bg-[var(--deal)]' : 'bg-border',
                      )}
                    />
                  ) : null}
                  <span
                    className={cn(
                      'relative flex size-6 items-center justify-center rounded-full border-2 bg-white',
                      done ? 'border-[var(--deal)] bg-[var(--deal)] text-white' : 'border-border',
                    )}
                  >
                    {done ? <Check className="size-3.5" aria-hidden /> : null}
                  </span>
                </span>
                <span
                  className={cn(
                    'mt-1.5 text-[11px] leading-tight sm:text-xs',
                    done ? 'font-medium' : 'text-muted-foreground',
                  )}
                >
                  {label}
                </span>
                {at && done ? (
                  <span className="hidden text-[10px] text-muted-foreground sm:block">{formatDateTime(at)}</span>
                ) : null}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
