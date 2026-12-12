import Link from 'next/link';
import { Button } from '@/components/ui/button';

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 p-8 text-center">
      <h1 className="font-semibold text-4xl tracking-tight">Full-stack Base</h1>
      <p className="max-w-md text-muted-foreground">
        Next.js, Postgres, Drizzle and Better Auth. Edit <code className="font-mono">app/page.tsx</code> to start.
      </p>
      <div className="flex gap-3">
        <Button asChild>
          <Link href="/sign-up">Sign up</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/login">Sign in</Link>
        </Button>
      </div>
    </main>
  );
}
