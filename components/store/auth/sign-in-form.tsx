'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { signIn } from '@/lib/auth-client';
import { normalizeIndianMobile } from '@/lib/phone';
import { safeRedirect } from '@/lib/redirect';

/** Runs after a successful sign-in, e.g. to move a guest cart into the account. */
export type AfterSignIn = () => Promise<void>;

export function SignInForm({ afterSignIn }: { afterSignIn?: AfterSignIn }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = safeRedirect(searchParams.get('next'), '/');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const phoneNumber = normalizeIndianMobile(String(form.get('mobile')));
    if (!phoneNumber) return setError('Enter a 10-digit mobile number.');
    setPending(true);
    setError(null);
    const { data, error: signInError } = await signIn.phoneNumber({
      phoneNumber,
      password: String(form.get('password')),
    });
    if (signInError) {
      setPending(false);
      setError(
        signInError.status === 403
          ? (signInError.message ?? 'This account is blocked.')
          : 'Mobile number or password is incorrect.',
      );
      return;
    }
    if (data && 'twoFactorRedirect' in data && data.twoFactorRedirect) return;
    if (afterSignIn) await afterSignIn();
    router.push(next);
    router.refresh();
  }

  return (
    <form method="post" onSubmit={onSubmit} className="grid gap-4">
      <div className="grid gap-2">
        <Label htmlFor="mobile">Mobile number</Label>
        <Input
          id="mobile"
          name="mobile"
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          placeholder="98480 12345"
          required
          autoFocus
        />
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
      <Button type="submit" disabled={pending} className="h-11">
        {pending ? 'Signing in…' : 'Sign in'}
      </Button>
      <p className="text-center text-muted-foreground text-sm">
        New to Wrrap Wear?{' '}
        <Link
          href={`/sign-up${next !== '/' ? `?next=${encodeURIComponent(next)}` : ''}`}
          className="font-medium text-primary hover:underline"
        >
          Create an account
        </Link>
      </p>
    </form>
  );
}
