'use client';

import { Copy, UserPlus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { inviteStaff } from '@/app/(admin)/admin/(shell)/users/actions';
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { assignableRoles, ROLE_LABELS, type Role } from '@/lib/permissions';

export function InviteStaffDialog({ actorRole }: { actorRole: Role }) {
  const router = useRouter();
  const roles = assignableRoles(actorRole).filter((role) => role !== 'customer');
  const [open, setOpen] = useState(false);
  const [role, setRole] = useState<string>(roles.includes('order_manager') ? 'order_manager' : (roles[0] ?? ''));
  const [link, setLink] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get('email'));
    startTransition(async () => {
      const result = await inviteStaff({ email, role });
      if (!result.ok) return void toast.error(result.error);
      setLink(result.data.url);
      router.refresh();
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setLink(null);
      }}
    >
      <DialogTrigger asChild>
        <Button>
          <UserPlus className="size-4" />
          Invite staff
        </Button>
      </DialogTrigger>
      <DialogContent className="admin-theme">
        <DialogHeader>
          <DialogTitle>{link ? 'Invite link ready' : 'Invite a staff member'}</DialogTitle>
          <DialogDescription>
            {link
              ? 'Send this link to them on WhatsApp or email. It works once and expires in 72 hours.'
              : 'They’ll choose their own password from the invite link.'}
          </DialogDescription>
        </DialogHeader>
        {link ? (
          <div className="grid gap-3">
            <Input readOnly value={link} onFocus={(event) => event.currentTarget.select()} aria-label="Invite link" />
            <Button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(link);
                toast.success('Invite link copied');
              }}
            >
              <Copy className="size-4" />
              Copy link
            </Button>
          </div>
        ) : (
          <form method="post" onSubmit={onSubmit} className="grid gap-4">
            <div className="grid gap-2">
              <Label htmlFor="invite-email">Email</Label>
              <Input id="invite-email" name="email" type="email" required autoFocus />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="invite-role">Role</Label>
              <Select value={role} onValueChange={setRole}>
                <SelectTrigger id="invite-role" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="admin-theme">
                  {roles.map((option) => (
                    <SelectItem key={option} value={option}>
                      {ROLE_LABELS[option]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button type="submit" disabled={pending || !role}>
              {pending ? 'Creating link…' : 'Create invite link'}
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
