import { StatusBadge, type Tone } from '@/components/admin/status-badge';
import { type OrderStatus, STATUS_LABELS } from '@/lib/orders/state';

const TONES: Record<OrderStatus, Tone> = {
  pending_payment: 'muted',
  payment_failed: 'danger',
  confirmed: 'action',
  packed: 'action',
  shipped: 'progress',
  in_transit: 'progress',
  out_for_delivery: 'progress',
  delivered: 'success',
  cancelled: 'muted',
  rto_initiated: 'danger',
  rto_delivered: 'danger',
  returned: 'neutral',
};

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  return <StatusBadge tone={TONES[status]}>{STATUS_LABELS[status]}</StatusBadge>;
}
