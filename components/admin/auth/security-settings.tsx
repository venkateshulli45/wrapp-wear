'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { twoFactor } from '@/lib/auth-client';

export function SecuritySettings({ canDisable }: { canDisable: boolean }) {
  const router = useRouter();
  const [codes, setCodes] = useState<string[] | null>(null);
  const [pending, setPending] = useState<'codes' | 'disable' | null>(null);

  async function run(event: React.FormEvent<HTMLFormElement>, kind: 'codes' | 'disable') {
    event.preventDefault();
    const form = event.currentTarget;
    const password = String(new FormData(form).get('password'));
    setPending(kind);
    if (kind === 'codes') {
      const { data, error } = await twoFactor.generateBackupCodes({ password });
      setPending(null);
      if (error || !data) return toast.error(error?.message ?? 'Password is incorrect.');
      setCodes(data.backupCodes);
      form.reset();
      return;
    }
    const { error } = await twoFactor.disable({ password });
    setPending(null);
    if (error) return toast.error(error.message ?? 'Password is incorrect.');
    toast.success('Two-step verification turned off');
    router.refresh();
  }

  return (
    <div className="grid gap-6">
      <form method="post" onSubmit={(event) => run(event, 'codes')} className="grid gap-2 sm:max-w-sm">
        <Label htmlFor="codes-password">Get new backup codes</Label>
        <p className="text-muted-foreground text-xs">Your old backup codes stop working.</p>
        <div className="flex gap-2">
          <Input id="codes-password" name="password" type="password" placeholder="Your password" required />
          <Button type="submit" variant="outline" disabled={pending !== null}>
            {pending === 'codes' ? 'Working…' : 'Get codes'}
          </Button>
        </div>
        {codes ? (
          <ul className="mt-2 grid grid-cols-2 gap-2 rounded-md border bg-background p-3 font-mono text-sm">
            {codes.map((code) => (
              <li key={code}>{code}</li>
            ))}
          </ul>
        ) : null}
      </form>

      {canDisable ? (
        <form method="post" onSubmit={(event) => run(event, 'disable')} className="grid gap-2 sm:max-w-sm">
          <Label htmlFor="disable-password">Turn off two-step verification</Label>
          <div className="flex gap-2">
            <Input id="disable-password" name="password" type="password" placeholder="Your password" required />
            <Button type="submit" variant="destructive" disabled={pending !== null}>
              {pending === 'disable' ? 'Working…' : 'Turn off'}
            </Button>
          </div>
        </form>
      ) : (
        <p className="text-muted-foreground text-sm">
          Two-step verification is required for staff, so it can’t be turned off here.
        </p>
      )}
    </div>
  );
}
