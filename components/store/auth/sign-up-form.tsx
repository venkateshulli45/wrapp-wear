'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState, useTransition } from 'react';
import { registerCustomer } from '@/app/(store)/sign-up/actions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { safeRedirect } from '@/lib/redirect';
import type { AfterSignIn } from './sign-in-form';

export function SignUpForm({ afterSignIn }: { afterSignIn?: AfterSignIn }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = safeRedirect(searchParams.get('next'), '/account');
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError(null);
    startTransition(async () => {
      const result = await registerCustomer({
        name: String(form.get('name')),
        mobile: String(form.get('mobile')),
        password: String(form.get('password')),
        email: String(form.get('email') ?? ''),
      });
      if (!result.ok) return setError(result.error);
      if (afterSignIn) await afterSignIn();
      router.push(next);
      router.refresh();
    });
  }

  return (
    <form method="post" onSubmit={onSubmit} className="grid gap-4">
      <div className="grid gap-2">
        <Label htmlFor="name">Your name</Label>
        <Input id="name" name="name" autoComplete="name" required autoFocus />
      </div>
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
        />
        <p className="text-muted-foreground text-xs">We use it to sign you in and for delivery updates.</p>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="password">Password</Label>
        <Input id="password" name="password" type="password" autoComplete="new-password" minLength={8} required />
        <p className="text-muted-foreground text-xs">At least 8 characters.</p>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="email">
          Email <span className="font-normal text-muted-foreground">(optional)</span>
        </Label>
        <Input id="email" name="email" type="email" autoComplete="email" />
      </div>
      {error ? (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      ) : null}
      <Button type="submit" disabled={pending} className="h-11">
        {pending ? 'Creating your account…' : 'Create account'}
      </Button>
      <p className="text-center text-muted-foreground text-sm">
        Already shopping with us?{' '}
        <Link
          href={`/login${next !== '/account' ? `?next=${encodeURIComponent(next)}` : ''}`}
          className="font-medium text-primary hover:underline"
        >
          Sign in
        </Link>
      </p>
    </form>
  );
}
