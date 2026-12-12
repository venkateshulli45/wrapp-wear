import { formatDistanceToNowStrict } from 'date-fns';

/** "5 minutes ago", or a fallback for missing dates. */
export function timeAgo(date: Date | string | null | undefined, fallback = 'Never'): string {
  if (!date) return fallback;
  return formatDistanceToNowStrict(new Date(date), { addSuffix: true });
}
