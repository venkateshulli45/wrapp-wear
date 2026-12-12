'use client';

import { useRouter } from 'next/navigation';
import { revokeAllForUser, revokeAllInScope, revokeSession } from '@/app/(admin)/admin/(shell)/sessions/actions';
import { ConfirmDialog } from '@/components/admin/confirm-dialog';
import { Button } from '@/components/ui/button';

function useSignedOutRedirect() {
  const router = useRouter();
  return (signedOutSelf: boolean) => {
    if (signedOutSelf) router.push('/admin/login');
    else router.refresh();
  };
}

export function RevokeSessionButton({
  sessionId,
  isCurrent,
  name,
}: {
  sessionId: string;
  isCurrent: boolean;
  name: string;
}) {
  const after = useSignedOutRedirect();
  let signedOutSelf = false;
  return (
    <ConfirmDialog
      trigger={
        <Button variant="ghost" size="sm" className="text-destructive">
          Sign out
        </Button>
      }
      title={isCurrent ? 'Sign out this device?' : `Sign ${name} out of this device?`}
      description={isCurrent ? 'You’ll go back to the sign-in page.' : 'They’ll need to sign in again on that device.'}
      confirmLabel="Sign out"
      successMessage="Signed out"
      destructive
      onConfirm={async () => {
        const result = await revokeSession({ sessionId });
        if (result.ok) signedOutSelf = result.data.signedOutSelf;
        return result;
      }}
      onDone={() => after(signedOutSelf)}
    />
  );
}

export function SignOutEverywhereButton({ userId, name, isSelf }: { userId: string; name: string; isSelf: boolean }) {
  const after = useSignedOutRedirect();
  return (
    <ConfirmDialog
      trigger={<Button variant="outline">Sign out everywhere</Button>}
      title={isSelf ? 'Sign yourself out everywhere?' : `Sign ${name} out everywhere?`}
      description="Every device they’re signed in on will need to sign in again."
      confirmLabel="Sign out everywhere"
      successMessage="Signed out on every device"
      destructive
      onConfirm={() => revokeAllForUser({ userId })}
      onDone={() => after(isSelf)}
    />
  );
}

export function BulkSignOutButton({ scope }: { scope: 'staff' | 'customers' }) {
  const label = scope === 'staff' ? 'Sign out all staff' : 'Sign out all customers';
  return (
    <ConfirmDialog
      trigger={
        <Button variant="outline" className="text-destructive">
          {label}
        </Button>
      }
      title={`${label}?`}
      description={
        scope === 'staff'
          ? 'Everyone on the staff you can manage is signed out, except you on this device. Use this if a password or phone may have been lost.'
          : 'Every customer is signed out of the store and has to sign in again before checking out.'
      }
      confirmLabel={label}
      successMessage={scope === 'staff' ? 'Staff signed out' : 'Customers signed out'}
      destructive
      typeToConfirm="SIGN OUT"
      onConfirm={() => revokeAllInScope({ scope })}
    />
  );
}
