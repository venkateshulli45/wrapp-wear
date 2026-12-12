import Link from 'next/link';

export function AuthCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto w-full max-w-sm px-4 py-10">
      <Link href="/" className="mb-8 block text-center font-display text-3xl italic tracking-tight">
        Wrrap Wear
      </Link>
      <div className="rounded-xl border bg-card p-6 shadow-sm">
        <h1 className="font-semibold text-xl">{title}</h1>
        <p className="mt-1 mb-6 text-muted-foreground text-sm">{subtitle}</p>
        {children}
      </div>
    </div>
  );
}
