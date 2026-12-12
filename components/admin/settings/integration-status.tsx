import { StatusBadge } from '@/components/admin/status-badge';
import type { IntegrationState } from '@/lib/integrations/state';

export function IntegrationStatus({ state, comingSoon }: { state: IntegrationState; comingSoon?: boolean }) {
  if (comingSoon) return <StatusBadge tone="muted">Coming later</StatusBadge>;
  if (!state.configured) return <StatusBadge tone="muted">Not set up</StatusBadge>;
  if (!state.readable) return <StatusBadge tone="danger">Keys unreadable</StatusBadge>;
  if (!state.isEnabled) return <StatusBadge tone="neutral">Off</StatusBadge>;
  return state.mode === 'live' ? (
    <StatusBadge tone="success">Live</StatusBadge>
  ) : (
    <StatusBadge tone="action">Test mode</StatusBadge>
  );
}
