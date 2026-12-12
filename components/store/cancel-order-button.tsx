'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { cancelOwnOrder } from '@/app/(store)/account/orders/actions';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';

export function CancelOrderButton({ orderNumber, paidOnline }: { orderNumber: string; paidOnline: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [pending, startTransition] = useTransition();

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button type="button" className="rounded-md border px-4 py-2 text-sm hover:bg-muted">
          Cancel order
        </button>
      </DialogTrigger>
      <DialogContent className="store-theme">
        <DialogHeader>
          <DialogTitle>Cancel order {orderNumber}?</DialogTitle>
          <DialogDescription>
            {paidOnline
              ? 'Your online payment will be refunded to the same account.'
              : 'Nothing has been charged, so there’s nothing to refund.'}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-1.5 text-sm">
          <label htmlFor="cancel-reason">Why are you cancelling? (optional)</label>
          <Textarea id="cancel-reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={2} />
        </div>
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const result = await cancelOwnOrder({ orderNumber, reason });
              if (!result.ok) return void toast.error(result.error);
              toast.success('Order cancelled');
              setOpen(false);
              router.refresh();
            })
          }
          className="h-11 rounded-md bg-destructive font-medium text-white disabled:opacity-60"
        >
          {pending ? 'Cancelling…' : 'Yes, cancel this order'}
        </button>
      </DialogContent>
    </Dialog>
  );
}
