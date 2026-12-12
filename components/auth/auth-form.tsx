'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { signIn, signUp } from '@/lib/auth-client';
import { safeRedirect } from '@/lib/redirect';

type Mode = 'login' | 'sign-up';

export function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [pending, setPending] = useState(false);
  const isSignUp = mode === 'sign-up';

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get('email'));
    const password = String(form.get('password'));

    setPending(true);
    const { error } = isSignUp
      ? await signUp.email({ email, password, name: String(form.get('name')) })
      : await signIn.email({ email, password });
    setPending(false);

    if (error) {
      toast.error(error.message ?? 'Something went wrong');
      return;
    }
    router.push(safeRedirect(searchParams.get('next')));
    router.refresh();
  }

  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle>{isSignUp ? 'Create an account' : 'Sign in'}</CardTitle>
        <CardDescription>{isSignUp ? 'Enter your details to get started.' : 'Welcome back.'}</CardDescription>
      </CardHeader>
      <form onSubmit={onSubmit}>
        <CardContent className="grid gap-4">
          {isSignUp && (
            <div className="grid gap-2">
              <Label htmlFor="name">Name</Label>
              <Input id="name" name="name" autoComplete="name" required />
            </div>
          )}
          <div className="grid gap-2">
            <Label htmlFor="email">Email</Label>
            <Input id="email" name="email" type="email" autoComplete="email" required />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              name="password"
              type="password"
              autoComplete={isSignUp ? 'new-password' : 'current-password'}
              minLength={8}
              required
            />
          </div>
        </CardContent>
        <CardFooter className="mt-6 flex flex-col gap-3">
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? 'Please wait…' : isSignUp ? 'Sign up' : 'Sign in'}
          </Button>
          <p className="text-muted-foreground text-sm">
            {isSignUp ? 'Already have an account? ' : "Don't have an account? "}
            <Link className="underline" href={isSignUp ? '/login' : '/sign-up'}>
              {isSignUp ? 'Sign in' : 'Sign up'}
            </Link>
          </p>
        </CardFooter>
      </form>
    </Card>
  );
}
