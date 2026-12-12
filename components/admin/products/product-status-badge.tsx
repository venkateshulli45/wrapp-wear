import { StatusBadge } from '@/components/admin/status-badge';
import type { ProductStatus } from '@/lib/db/schema/catalog';

const LABELS: Record<ProductStatus, string> = { draft: 'Draft', active: 'Live', archived: 'Hidden' };

export function ProductStatusBadge({ status }: { status: ProductStatus }) {
  return (
    <StatusBadge tone={status === 'active' ? 'success' : status === 'draft' ? 'action' : 'muted'}>
      {LABELS[status]}
    </StatusBadge>
  );
}
