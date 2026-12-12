import type { Metadata } from 'next';
import Link from 'next/link';
import { Button } from '@/components/ui/button';

export const metadata: Metadata = { title: 'No access' };

export default function ForbiddenPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="font-semibold text-2xl">You don't have access to this page</h1>
      <p className="max-w-md text-muted-foreground">
        Your role doesn't include this part of the admin. Ask a Super Admin if you think you need it.
      </p>
      <div className="flex gap-2">
        <Button asChild>
          <Link href="/admin">Back to admin</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/">Go to the store</Link>
        </Button>
      </div>
    </main>
  );
}
