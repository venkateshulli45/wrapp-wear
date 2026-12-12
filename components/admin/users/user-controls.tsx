'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import {
  banUser,
  changeRole,
  impersonate,
  removeStaff,
  resetTwoFactor,
  revokeInvite,
  unbanUser,
} from '@/app/(admin)/admin/(shell)/users/actions';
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
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { ROLE_LABELS, type Role } from '@/lib/permissions';

export function RoleSelect({ userId, current, options }: { userId: string; current: Role; options: Role[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const choices = options.includes(current) ? options : [current, ...options];

  return (
    <Select
      value={current}
      disabled={pending}
      onValueChange={(role) =>
        startTransition(async () => {
          const result = await changeRole({ userId, role });
          if (!result.ok) return void toast.error(result.error);
          toast.success(`Role changed to ${ROLE_LABELS[role as Role]}`);
          router.refresh();
        })
      }
    >
      <SelectTrigger className="w-48" aria-label="Role">
        <SelectValue />
      </SelectTrigger>
      <SelectContent className="admin-theme">
        {choices.map((role) => (
          <SelectItem key={role} value={role} disabled={!options.includes(role)}>
            {ROLE_LABELS[role]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

const BAN_LENGTHS = [
  { value: '1', label: '1 day' },
  { value: '7', label: '7 days' },
  { value: '30', label: '30 days' },
  { value: 'forever', label: 'Until unbanned' },
];

export function BanDialog({ userId, name }: { userId: string; name: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [length, setLength] = useState('forever');
  const [pending, startTransition] = useTransition();

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const reason = String(new FormData(event.currentTarget).get('reason'));
    startTransition(async () => {
      const result = await banUser({
        userId,
        reason,
        expiresInDays: length === 'forever' ? null : Number(length),
      });
      if (!result.ok) return void toast.error(result.error);
      toast.success(`${name} is banned and signed out`);
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" className="text-destructive">
          Ban
        </Button>
      </DialogTrigger>
      <DialogContent className="admin-theme">
        <DialogHeader>
          <DialogTitle>Ban {name}</DialogTitle>
          <DialogDescription>They’ll be signed out everywhere and can’t sign in until the ban ends.</DialogDescription>
        </DialogHeader>
        <form method="post" onSubmit={onSubmit} className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor="ban-reason">Reason</Label>
            <Textarea
              id="ban-reason"
              name="reason"
              required
              rows={3}
              placeholder="For example: repeated fake COD orders"
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="ban-length">How long</Label>
            <Select value={length} onValueChange={setLength}>
              <SelectTrigger id="ban-length" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="admin-theme">
                {BAN_LENGTHS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button type="submit" variant="destructive" disabled={pending}>
            {pending ? 'Banning…' : 'Ban and sign out'}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function UnbanButton({ userId, name }: { userId: string; name: string }) {
  return (
    <ConfirmDialog
      trigger={<Button variant="outline">Unban</Button>}
      title={`Unban ${name}?`}
      description="They’ll be able to sign in again."
      confirmLabel="Unban"
      successMessage={`${name} is unbanned`}
      onConfirm={() => unbanUser({ userId })}
    />
  );
}

export function RemoveStaffButton({ userId, name }: { userId: string; name: string }) {
  return (
    <ConfirmDialog
      trigger={
        <Button variant="outline" className="text-destructive">
          Remove from staff
        </Button>
      }
      title={`Remove ${name} from staff?`}
      description="They lose admin access, are signed out everywhere and can’t sign in. Their past actions stay in the audit log."
      confirmLabel="Remove from staff"
      successMessage={`${name} was removed from staff`}
      destructive
      onConfirm={() => removeStaff({ userId })}
    />
  );
}

export function ResetTwoFactorButton({ userId, name }: { userId: string; name: string }) {
  return (
    <ConfirmDialog
      trigger={<Button variant="outline">Reset two-step verification</Button>}
      title={`Reset two-step verification for ${name}?`}
      description="Use this when they’ve lost their phone. They’ll be signed out and set it up again at their next sign-in."
      confirmLabel="Reset"
      successMessage="Two-step verification reset"
      onConfirm={() => resetTwoFactor({ userId })}
    />
  );
}

export function ImpersonateButton({ userId, name }: { userId: string; name: string }) {
  return (
    <ConfirmDialog
      trigger={<Button variant="outline">View store as {name.split(' ')[0]}</Button>}
      title={`View the store as ${name}?`}
      description="You’ll be signed in as this customer for up to 30 minutes, to see what they see. Use the banner at the top of the store to switch back. This is recorded in the audit log."
      confirmLabel="View store as customer"
      successMessage={`Viewing the store as ${name}`}
      onConfirm={() => impersonate({ userId })}
      // A full page load, so the store picks up the customer's session.
      onDone={() => window.location.assign('/')}
    />
  );
}

export function RevokeInviteButton({ id, email }: { id: string; email: string }) {
  return (
    <ConfirmDialog
      trigger={
        <Button variant="ghost" size="sm" className="text-destructive">
          Cancel invite
        </Button>
      }
      title={`Cancel the invite for ${email}?`}
      description="The link stops working straight away."
      confirmLabel="Cancel invite"
      successMessage="Invite cancelled"
      destructive
      onConfirm={() => revokeInvite({ id })}
    />
  );
}
