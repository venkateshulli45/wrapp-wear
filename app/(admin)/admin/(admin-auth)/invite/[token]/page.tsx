import type { Metadata } from 'next';
import Link from 'next/link';
import { AcceptInviteForm } from '@/components/admin/users/accept-invite-form';
import { ROLE_LABELS } from '@/lib/permissions';
import { findInvite } from '@/lib/users/manage';

export const metadata: Metadata = { title: 'Join the Wrrap Wear team' };

const PROBLEMS = {
  invalid: 'This invite link is not valid. Check you copied the whole link.',
  used: 'This invite has already been used. Sign in instead.',
  expired: 'This invite has expired. Ask a Super Admin or Admin to send a new one.',
};

export default async function AcceptInvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const found = await findInvite(token);

  if (found.status !== 'ok') {
    return (
      <>
        <h1 className="font-semibold text-2xl tracking-tight">Invite unavailable</h1>
        <p className="mt-2 mb-6 text-muted-foreground text-sm">{PROBLEMS[found.status]}</p>
        <Link href="/admin/login" className="text-primary text-sm underline-offset-4 hover:underline">
          Go to sign in
        </Link>
      </>
    );
  }

  const role = found.invite.role as keyof typeof ROLE_LABELS;
  return (
    <>
      <h1 className="font-semibold text-2xl tracking-tight">Join the Wrrap Wear team</h1>
      <p className="mt-1 mb-6 text-muted-foreground text-sm">
        You’ve been invited as {ROLE_LABELS[role] ?? role}. Choose a password to finish setting up {found.invite.email}.
      </p>
      <AcceptInviteForm token={token} email={found.invite.email} />
    </>
  );
}
