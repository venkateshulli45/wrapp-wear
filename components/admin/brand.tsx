import { cn } from '@/lib/utils';

/** Wordmark for the admin console. */
export function AdminBrand({ className, inverted = false }: { className?: string; inverted?: boolean }) {
  return (
    <span className={cn('inline-flex items-baseline gap-2', className)}>
      <span className={cn('font-semibold text-lg tracking-tight', inverted ? 'text-white' : 'text-foreground')}>
        Wrrap Wear
      </span>
      <span className={cn('text-xs', inverted ? 'text-sidebar-primary' : 'text-primary')}>Admin</span>
    </span>
  );
}
