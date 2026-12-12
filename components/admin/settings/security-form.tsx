'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { type SecuritySettingsInput, saveSecuritySettings } from '@/app/(admin)/admin/(shell)/settings/actions';
import { Button } from '@/components/ui/button';
import { Section, SwitchField, TextField } from './fields';

export function SecuritySettingsForm({
  initial,
  actorHas2fa,
}: {
  initial: SecuritySettingsInput;
  actorHas2fa: boolean;
}) {
  const router = useRouter();
  const [values, setValues] = useState(initial);
  const [pending, startTransition] = useTransition();
  const text = (key: Exclude<keyof SecuritySettingsInput, 'staff2faRequired'>) => ({
    value: values[key],
    inputMode: 'numeric' as const,
    onChange: (event: React.ChangeEvent<HTMLInputElement>) =>
      setValues((current) => ({ ...current, [key]: event.target.value })),
  });

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    startTransition(async () => {
      const result = await saveSecuritySettings(values);
      if (!result.ok) return void toast.error(result.error);
      toast.success(result.data.changed.length ? 'Security settings saved' : 'Nothing to save, no changes');
      router.refresh();
    });
  }

  return (
    <form method="post" onSubmit={onSubmit} className="rounded-lg border bg-card p-6">
      <Section title="Sign-in length" description="New limits apply from each person’s next sign-in.">
        <TextField
          id="customerDays"
          label="Customers stay signed in for"
          suffix="days"
          {...text('customerLifetimeDays')}
        />
        <TextField
          id="staffHours"
          label="Staff stay signed in for at most"
          suffix="hours"
          {...text('staffLifetimeHours')}
        />
        <TextField
          id="idle"
          label="Sign staff out after inactivity of"
          suffix="minutes"
          hint="Protects a shared or forgotten computer at the shop."
          {...text('staffIdleMinutes')}
        />
        <TextField
          id="maxSessions"
          label="Devices each staff member can use at once"
          hint="Signing in on one more device signs out the oldest."
          {...text('maxStaffSessions')}
        />
      </Section>
      <Section title="Two-step verification" description="An authenticator-app code after the password.">
        <SwitchField
          id="require2fa"
          label="Require it for all staff"
          hint={
            actorHas2fa ? (
              'Staff without it are asked to set it up at their next page load.'
            ) : (
              <>
                Turn it on for your own account first, in{' '}
                <Link href="/admin/account/security" className="text-primary underline-offset-4 hover:underline">
                  Sign-in security
                </Link>
                .
              </>
            )
          }
          checked={values.staff2faRequired}
          disabled={!actorHas2fa && !values.staff2faRequired}
          onCheckedChange={(checked) => setValues((current) => ({ ...current, staff2faRequired: checked }))}
        />
      </Section>
      <div className="flex justify-end pt-2">
        <Button type="submit" disabled={pending}>
          {pending ? 'Saving…' : 'Save security settings'}
        </Button>
      </div>
    </form>
  );
}
