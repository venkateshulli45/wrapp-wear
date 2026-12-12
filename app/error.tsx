'use client';

import { useEffect } from 'react';
import { Button } from '@/components/ui/button';

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    // Hook your error tracker (e.g. Sentry) in here.
    console.error(error);
  }, [error]);

  return (
    <main className="flex min-h-[60vh] flex-col items-center justify-center gap-4 p-8 text-center">
      <h1 className="font-semibold text-2xl">Something went wrong</h1>
      <p className="max-w-md text-muted-foreground">
        An unexpected error occurred. Try again, and if it keeps happening, contact support.
      </p>
      {error.digest && <p className="font-mono text-muted-foreground text-xs">Error ID: {error.digest}</p>}
      <Button onClick={reset}>Try again</Button>
    </main>
  );
}
