'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { twoFactor } from '@/lib/auth-client';
import { safeRedirect } from '@/lib/redirect';

export function TwoFactorVerifyForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [useBackup, setUseBackup] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = String(new FormData(event.currentTarget).get('code')).replace(/\s+/g, '');
    setPending(true);
    setError(null);
    const { error: verifyError } = useBackup
      ? await twoFactor.verifyBackupCode({ code })
      : await twoFactor.verifyTotp({ code });
    if (verifyError) {
      setPending(false);
      setError(
        verifyError.status === 401 && !useBackup
          ? 'That code didn’t match. Check your app and try the newest code.'
          : (verifyError.message ?? 'That code didn’t work. Sign in again to get a new chance.'),
      );
      return;
    }
    router.push(safeRedirect(searchParams.get('next'), '/admin'));
    router.refresh();
  }

  return (
    <form method="post" onSubmit={onSubmit} className="grid gap-4">
      <div className="grid gap-2">
        <Label htmlFor="code">{useBackup ? 'Backup code' : 'Code'}</Label>
        <Input
          id="code"
          name="code"
          required
          autoFocus
          autoComplete="one-time-code"
          inputMode={useBackup ? 'text' : 'numeric'}
          pattern={useBackup ? undefined : '[0-9 ]{6,7}'}
          className="text-lg tracking-widest"
        />
      </div>
      {error ? (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      ) : null}
      <Button type="submit" disabled={pending}>
        {pending ? 'Checking…' : 'Verify'}
      </Button>
      <button
        type="button"
        className="text-left text-muted-foreground text-sm underline-offset-4 hover:underline"
        onClick={() => {
          setUseBackup((value) => !value);
          setError(null);
        }}
      >
        {useBackup ? 'Use a code from my app instead' : 'Lost your phone? Use a backup code'}
      </button>
    </form>
  );
}
