import Link from 'next/link';
import { cn } from '@/lib/utils';

export function StoreBrand({ className }: { className?: string }) {
  return (
    <Link href="/" className={cn('font-display text-2xl text-primary italic leading-none tracking-tight', className)}>
      Wrrap Wear
    </Link>
  );
}
