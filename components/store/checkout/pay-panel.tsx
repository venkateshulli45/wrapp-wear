'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, useTransition } from 'react';
import { startOnlinePayment, switchToCod } from '@/app/(store)/checkout/actions';
import { formatINR } from '@/lib/format';

/** Opens Cashfree's payment page for an unpaid order; offers COD if payment can't start. */
export function PayPanel({
  orderNumber,
  totalPaise,
  codAllowed,
  autoStart,
}: {
  orderNumber: string;
  totalPaise: number;
  codAllowed: boolean;
  autoStart: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [switching, startSwitch] = useTransition();
  const started = useRef(false);

  const pay = useCallback(async () => {
    setBusy(true);
    setError(null);
    const result = await startOnlinePayment({ orderNumber });
    if (!result.ok) {
      setBusy(false);
      return setError(result.error);
    }
    const { load } = await import('@cashfreepayments/cashfree-js');
    const cashfree = await load({ mode: result.data.mode === 'live' ? 'production' : 'sandbox' });
    if (!cashfree) {
      setBusy(false);
      return setError('Couldn’t open the payment page. Try again.');
    }
    await cashfree.checkout({ paymentSessionId: result.data.paymentSessionId, redirectTarget: '_self' });
  }, [orderNumber]);

  useEffect(() => {
    if (autoStart && !started.current) {
      started.current = true;
      void pay();
    }
  }, [autoStart, pay]);

  return (
    <div className="grid gap-3">
      <button
        type="button"
        onClick={() => void pay()}
        disabled={busy || switching}
        className="h-12 rounded-md bg-[var(--buy)] font-semibold text-[var(--buy-foreground)] disabled:opacity-60"
      >
        {busy ? 'Opening secure payment…' : `Pay ${formatINR(totalPaise)}`}
      </button>
      {codAllowed ? (
        <button
          type="button"
          disabled={busy || switching}
          onClick={() =>
            startSwitch(async () => {
              const result = await switchToCod({ orderNumber });
              if (!result.ok) return setError(result.error);
              router.push(`/account/orders/${orderNumber}?placed=1`);
              router.refresh();
            })
          }
          className="h-11 rounded-md border font-medium text-sm hover:bg-muted"
        >
          {switching ? 'Switching…' : 'Pay on delivery instead'}
        </button>
      ) : null}
      {error ? (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      ) : null}
    </div>
  );
}
