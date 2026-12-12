'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { addOrderNote, changeOrderStatus } from '@/app/(admin)/admin/(shell)/orders/actions';
import { ConfirmDialog } from '@/components/admin/confirm-dialog';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Textarea } from '@/components/ui/textarea';
import { MANUAL_TRANSITIONS, type OrderStatus } from '@/lib/orders/state';

export function OrderActions({
  orderId,
  orderNumber,
  status,
  paymentMethod,
}: {
  orderId: string;
  orderNumber: string;
  status: OrderStatus;
  paymentMethod: 'prepaid' | 'cod';
}) {
  const next = (MANUAL_TRANSITIONS[status] ?? []).filter(
    (to) => !(status === 'pending_payment' && to === 'confirmed' && paymentMethod !== 'cod'),
  );
  if (next.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">Updates for this order now come from Delhivery and Cashfree.</p>
    );
  }
  return (
    <div className="flex flex-wrap gap-2">
      {next.includes('confirmed') ? (
        <ConfirmDialog
          trigger={<Button>Confirm COD order</Button>}
          title={`Confirm ${orderNumber}?`}
          description="Use this after checking the order is genuine, for example by calling the customer."
          confirmLabel="Confirm order"
          successMessage="Order confirmed"
          onConfirm={() => changeOrderStatus({ orderId, to: 'confirmed', expectedFrom: status })}
        />
      ) : null}
      {next.includes('packed') ? (
        <ConfirmDialog
          trigger={<Button>Mark packed</Button>}
          title={`Mark ${orderNumber} packed?`}
          description="It moves to the Shipped tab, ready for a Delhivery pickup or local delivery."
          confirmLabel="Mark packed"
          successMessage="Marked packed"
          onConfirm={() => changeOrderStatus({ orderId, to: 'packed', expectedFrom: status })}
        />
      ) : null}
      {next.includes('shipped') ? <ShipDialog orderId={orderId} orderNumber={orderNumber} /> : null}
      {next.includes('cancelled') ? <CancelDialog orderId={orderId} orderNumber={orderNumber} status={status} /> : null}
    </div>
  );
}

function ShipDialog({ orderId, orderNumber }: { orderId: string; orderNumber: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [carrier, setCarrier] = useState<'delhivery' | 'local'>('delhivery');
  const [pending, startTransition] = useTransition();

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const awb = String(new FormData(event.currentTarget).get('awb') ?? '');
    startTransition(async () => {
      const result = await changeOrderStatus({ orderId, to: 'shipped', expectedFrom: 'packed', carrier, awb });
      if (!result.ok) return void toast.error(result.error);
      toast.success('Marked shipped');
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>Mark shipped</Button>
      </DialogTrigger>
      <DialogContent className="admin-theme">
        <DialogHeader>
          <DialogTitle>Ship {orderNumber}</DialogTitle>
          <DialogDescription>Tracking updates come in automatically once Delhivery scans the parcel.</DialogDescription>
        </DialogHeader>
        <form method="post" onSubmit={onSubmit} className="grid gap-4">
          <RadioGroup
            value={carrier}
            onValueChange={(value) => setCarrier(value as 'delhivery' | 'local')}
            className="grid gap-2"
          >
            <div className="flex items-center gap-3">
              <RadioGroupItem value="delhivery" id="carrier-delhivery" />
              <Label htmlFor="carrier-delhivery" className="font-normal">
                Delhivery
              </Label>
            </div>
            <div className="flex items-center gap-3">
              <RadioGroupItem value="local" id="carrier-local" />
              <Label htmlFor="carrier-local" className="font-normal">
                Local delivery in Visakhapatnam (own rider, Porter or Borzo)
              </Label>
            </div>
          </RadioGroup>
          {carrier === 'delhivery' ? (
            <div className="grid gap-2">
              <Label htmlFor="awb">AWB number</Label>
              <Input id="awb" name="awb" required autoComplete="off" placeholder="From the Delhivery label" />
            </div>
          ) : null}
          <Button type="submit" disabled={pending}>
            {pending ? 'Saving…' : 'Mark shipped'}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function CancelDialog({ orderId, orderNumber, status }: { orderId: string; orderNumber: string; status: OrderStatus }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const note = String(new FormData(event.currentTarget).get('reason'));
    startTransition(async () => {
      const result = await changeOrderStatus({ orderId, to: 'cancelled', expectedFrom: status, note });
      if (!result.ok) return void toast.error(result.error);
      toast.success('Order cancelled');
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" className="text-destructive">
          Cancel order
        </Button>
      </DialogTrigger>
      <DialogContent className="admin-theme">
        <DialogHeader>
          <DialogTitle>Cancel {orderNumber}?</DialogTitle>
          <DialogDescription>
            The items go back into stock. Refund any online payment from the payment panel once refunds are connected.
          </DialogDescription>
        </DialogHeader>
        <form method="post" onSubmit={onSubmit} className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor="reason">Reason</Label>
            <Textarea id="reason" name="reason" required rows={3} placeholder="For example: customer asked to cancel" />
          </div>
          <Button type="submit" variant="destructive" disabled={pending}>
            {pending ? 'Cancelling…' : 'Cancel order'}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function AddNoteForm({ orderId }: { orderId: string }) {
  const router = useRouter();
  const [note, setNote] = useState('');
  const [pending, startTransition] = useTransition();
  return (
    <form
      method="post"
      className="grid gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        startTransition(async () => {
          const result = await addOrderNote({ orderId, note });
          if (!result.ok) return void toast.error(result.error);
          setNote('');
          router.refresh();
        });
      }}
    >
      <Label htmlFor="note" className="sr-only">
        Add a note
      </Label>
      <Textarea
        id="note"
        value={note}
        onChange={(event) => setNote(event.target.value)}
        rows={2}
        placeholder="Add a note for the team, for example “Customer asked for evening delivery”"
      />
      <div className="flex justify-end">
        <Button type="submit" size="sm" variant="outline" disabled={pending || !note.trim()}>
          {pending ? 'Adding…' : 'Add note'}
        </Button>
      </div>
    </form>
  );
}
