import { cn } from '@/lib/utils';

export type Tone = 'neutral' | 'action' | 'progress' | 'success' | 'danger' | 'muted';

const TONES: Record<Tone, string> = {
  neutral: 'bg-secondary text-secondary-foreground',
  action: 'bg-[var(--warning-soft)] text-[var(--warning)]',
  progress: 'bg-[var(--info-soft)] text-[var(--info)]',
  success: 'bg-[var(--success-soft)] text-[var(--success)]',
  danger: 'bg-[var(--danger-soft)] text-destructive',
  muted: 'bg-muted text-muted-foreground',
};

export function StatusBadge({
  tone,
  children,
  className,
}: {
  tone: Tone;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center whitespace-nowrap rounded-md px-2 py-0.5 font-medium text-xs',
        TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
