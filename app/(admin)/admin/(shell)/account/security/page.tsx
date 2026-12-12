import type { Metadata } from 'next';
import Link from 'next/link';
import { SecuritySettings } from '@/components/admin/auth/security-settings';
import { PageHeader } from '@/components/admin/page-header';
import { StatusBadge } from '@/components/admin/status-badge';
import { Button } from '@/components/ui/button';
import { requireStaff } from '@/lib/authz';
import { getSetting } from '@/lib/settings';

export const metadata: Metadata = { title: 'Sign-in security' };

export default async function AccountSecurityPage() {
  const staff = await requireStaff();
  const required = await getSetting('security.staff_2fa_required');

  return (
    <div className="max-w-2xl">
      <PageHeader title="Sign-in security" description="How you sign in to the Wrrap Wear admin." />
      <section className="rounded-lg border bg-card p-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="font-medium">Two-step verification</h2>
            <p className="mt-1 text-muted-foreground text-sm">
              A code from your authenticator app is needed after your password.
            </p>
          </div>
          <StatusBadge tone={staff.twoFactorEnabled ? 'success' : 'action'}>
            {staff.twoFactorEnabled ? 'On' : 'Off'}
          </StatusBadge>
        </div>
        <div className="mt-4 border-t pt-4">
          {staff.twoFactorEnabled ? (
            <SecuritySettings canDisable={!required} />
          ) : (
            <Button asChild>
              <Link href="/admin/two-factor/setup">Set up two-step verification</Link>
            </Button>
          )}
        </div>
      </section>
    </div>
  );
}
