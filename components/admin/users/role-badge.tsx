import { StatusBadge, type Tone } from '@/components/admin/status-badge';
import { isRole, ROLE_LABELS } from '@/lib/permissions';

const TONES: Record<string, Tone> = {
  super_admin: 'progress',
  admin: 'progress',
  order_manager: 'neutral',
  catalog_manager: 'neutral',
  support: 'neutral',
  customer: 'muted',
};

export function RoleBadge({ role }: { role: string }) {
  return <StatusBadge tone={TONES[role] ?? 'muted'}>{isRole(role) ? ROLE_LABELS[role] : role}</StatusBadge>;
}

export function AccountStatus({ banned, banExpires }: { banned: boolean | null; banExpires?: Date | null }) {
  if (!banned) return <StatusBadge tone="success">Active</StatusBadge>;
  return <StatusBadge tone="danger">{banExpires ? 'Banned for now' : 'Banned'}</StatusBadge>;
}
