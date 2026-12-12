'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { signIn } from '@/lib/auth-client';
import { safeRedirect } from '@/lib/redirect';

export function AdminLoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError(null);
    const { data, error: signInError } = await signIn.email({
      email: String(form.get('email')),
      password: String(form.get('password')),
    });
    if (signInError) {
      setPending(false);
      setError(
        signInError.status === 403
          ? (signInError.message ?? 'This account is blocked.')
          : 'Email or password is incorrect.',
      );
      return;
    }
    // Accounts with two-step verification are sent to /admin/two-factor by the auth client.
    if (data && 'twoFactorRedirect' in data && data.twoFactorRedirect) return;
    router.push(safeRedirect(searchParams.get('next'), '/admin'));
    router.refresh();
  }

  return (
    <form method="post" onSubmit={onSubmit} className="grid gap-4">
      <div className="grid gap-2">
        <Label htmlFor="email">Email</Label>
        <Input id="email" name="email" type="email" autoComplete="username" required autoFocus />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="password">Password</Label>
        <Input id="password" name="password" type="password" autoComplete="current-password" required />
      </div>
      {error ? (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      ) : null}
      <Button type="submit" disabled={pending} className="mt-2">
        {pending ? 'Signing in…' : 'Sign in'}
      </Button>
    </form>
  );
}
