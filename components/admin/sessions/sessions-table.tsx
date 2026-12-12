import { Monitor, Smartphone, Tablet } from 'lucide-react';
import Link from 'next/link';
import { type Column, DataTable } from '@/components/admin/data-table';
import { StatusBadge } from '@/components/admin/status-badge';
import { RoleBadge } from '@/components/admin/users/role-badge';
import { formatDateTime, formatIp } from '@/lib/format';
import { timeAgo } from '@/lib/relative-time';
import type { SessionRow } from '@/lib/sessions/queries';
import { RevokeSessionButton } from './session-controls';

const DEVICE_ICONS = { desktop: Monitor, mobile: Smartphone, tablet: Tablet, unknown: Monitor };

export function SessionsTable({
  rows,
  total,
  page,
  pageSize,
  basePath,
  searchParams,
  showUser = true,
  canRevoke,
  emptyText,
}: {
  rows: SessionRow[];
  total: number;
  page: number;
  pageSize: number;
  basePath: string;
  searchParams: Record<string, string | string[] | undefined>;
  showUser?: boolean;
  canRevoke: (row: SessionRow) => boolean;
  emptyText: string;
}) {
  const columns: Column<SessionRow>[] = [
    ...(showUser
      ? [
          {
            key: 'user',
            header: 'Person',
            cell: (row: SessionRow) => (
              <Link href={`/admin/users/${row.userId}`} className="hover:underline">
                <span className="font-medium">{row.userName}</span>
                <span className="block text-muted-foreground text-xs">{row.userEmail}</span>
              </Link>
            ),
          },
          { key: 'role', header: 'Role', cell: (row: SessionRow) => <RoleBadge role={row.role} /> },
        ]
      : []),
    {
      key: 'device',
      header: 'Device',
      cell: (row) => {
        const Icon = DEVICE_ICONS[row.device];
        return (
          <span className="flex items-center gap-2">
            <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            <span>
              {row.browser} on {row.os}
              <span className="flex flex-wrap gap-1">
                {row.isCurrent ? <StatusBadge tone="success">This device</StatusBadge> : null}
                {row.impersonatedBy ? <StatusBadge tone="action">Viewed by staff</StatusBadge> : null}
              </span>
            </span>
          </span>
        );
      },
    },
    { key: 'ip', header: 'IP address', cell: (row) => formatIp(row.ip) },
    {
      key: 'active',
      header: 'Last active',
      cell: (row) => <span title={formatDateTime(row.updatedAt)}>{timeAgo(row.updatedAt)}</span>,
    },
    { key: 'started', header: 'Signed in', cell: (row) => formatDateTime(row.createdAt) },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      className: 'text-right',
      cell: (row) =>
        canRevoke(row) ? (
          <RevokeSessionButton sessionId={row.id} isCurrent={row.isCurrent} name={row.userName} />
        ) : null,
    },
  ];

  return (
    <DataTable
      columns={columns}
      rows={rows}
      rowKey={(row) => row.id}
      total={total}
      page={page}
      pageSize={pageSize}
      basePath={basePath}
      searchParams={searchParams}
      emptyText={emptyText}
    />
  );
}
