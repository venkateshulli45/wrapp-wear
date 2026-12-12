import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { OrderStatusBadge } from '@/components/admin/order-status-badge';
import { PageHeader } from '@/components/admin/page-header';
import { SignOutEverywhereButton } from '@/components/admin/sessions/session-controls';
import { SessionsTable } from '@/components/admin/sessions/sessions-table';
import { StatusBadge } from '@/components/admin/status-badge';
import { AccountStatus, RoleBadge } from '@/components/admin/users/role-badge';
import {
  BanDialog,
  ImpersonateButton,
  RemoveStaffButton,
  ResetTwoFactorButton,
  RoleSelect,
  UnbanButton,
} from '@/components/admin/users/user-controls';
import { requirePermission } from '@/lib/authz';
import { formatDateTime, formatINR } from '@/lib/format';
import { assignableRoles, can, canManageRole, isRole, isStaff, type Role } from '@/lib/permissions';
import { timeAgo } from '@/lib/relative-time';
import { listActiveSessions } from '@/lib/sessions/queries';
import { getUserDetail } from '@/lib/users/queries';

export const metadata: Metadata = { title: 'User' };

const ACTION_LABELS: Record<string, string> = {
  'user.role_changed': 'Role changed',
  'user.banned': 'Banned',
  'user.unbanned': 'Unbanned',
  'user.2fa_reset': 'Two-step verification reset',
  'user.impersonated': 'Store viewed as this customer',
  'staff.removed': 'Removed from staff',
  'staff.invite_accepted': 'Joined the team',
  'staff.invited': 'Invited a staff member',
  'order.status_changed': 'Changed an order’s status',
  'setting.updated': 'Changed a setting',
  'integration.updated': 'Changed an external app',
  'session.revoked': 'Signed out a session',
};

export default async function UserDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requirePermission('customers:view');
  const { id } = await params;
  const detail = await getUserDetail(id);
  if (!detail || !isRole(detail.user.role)) notFound();
  const target = detail.user;
  const targetRole = target.role as Role;
  const targetIsStaff = isStaff(targetRole);
  if (targetIsStaff && !can(viewer.role, 'staff:manage')) redirect('/admin/forbidden');

  const isSelf = target.id === viewer.id;
  const manageable = canManageRole(viewer.role, targetRole);
  const canBan = can(viewer.role, 'customers:manage') && manageable && !isSelf;
  const canChangeRole = can(viewer.role, 'staff:manage') && manageable;
  const canEndSessions = isSelf || (can(viewer.role, 'sessions:manage') && manageable);
  const sessions = canEndSessions
    ? await listActiveSessions({ scope: 'all', page: 1, currentSessionId: viewer.sessionId, userId: target.id })
    : null;

  return (
    <>
      <p className="mb-2 text-sm">
        <Link
          href={targetIsStaff ? '/admin/users' : '/admin/users?tab=customers'}
          className="text-muted-foreground hover:text-foreground"
        >
          Users
        </Link>
      </p>
      <PageHeader
        title={target.name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <RoleBadge role={targetRole} />
            <AccountStatus banned={target.banned} banExpires={target.banExpires} />
          </span>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="grid content-start gap-6">
          <section className="rounded-lg border bg-card p-5">
            <h2 className="mb-4 font-medium">Details</h2>
            <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
              <Detail label="Email">{target.email}</Detail>
              <Detail label="Mobile">{target.phoneNumber ?? '—'}</Detail>
              <Detail label="Joined">{formatDateTime(target.createdAt)}</Detail>
              <Detail label="Last sign-in">{target.lastLoginAt ? formatDateTime(target.lastLoginAt) : 'Never'}</Detail>
              <Detail label="Signed in on">
                {detail.activeSessions === 1 ? '1 device' : `${detail.activeSessions} devices`}
              </Detail>
              {targetIsStaff ? (
                <Detail label="Two-step verification">
                  <StatusBadge tone={target.twoFactorEnabled ? 'success' : 'action'}>
                    {target.twoFactorEnabled ? 'On' : 'Off'}
                  </StatusBadge>
                </Detail>
              ) : null}
              {target.banned ? (
                <Detail label="Ban reason">
                  {target.banReason ?? '—'}
                  {target.banExpires ? ` (until ${formatDateTime(target.banExpires)})` : ''}
                </Detail>
              ) : null}
            </dl>
          </section>

          {!targetIsStaff ? (
            <section className="rounded-lg border bg-card">
              <h2 className="border-b px-5 py-3 font-medium">Recent orders</h2>
              {detail.orders.length === 0 ? (
                <p className="px-5 py-6 text-muted-foreground text-sm">No orders yet.</p>
              ) : (
                <ul className="divide-y text-sm">
                  {detail.orders.map((row) => (
                    <li key={row.id} className="flex items-center justify-between gap-4 px-5 py-2.5">
                      <div className="min-w-0">
                        <Link href={`/admin/orders/${row.id}`} className="font-medium tabular-nums hover:underline">
                          {row.orderNumber}
                        </Link>
                        <span className="block text-muted-foreground text-xs">{formatDateTime(row.placedAt)}</span>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <span className="tabular-nums">{formatINR(row.totalPaise)}</span>
                        <OrderStatusBadge status={row.status} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ) : null}

          {sessions ? (
            <section className="grid gap-3">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-medium">Signed-in devices</h2>
                {sessions.total > 0 ? (
                  <SignOutEverywhereButton userId={target.id} name={target.name} isSelf={isSelf} />
                ) : null}
              </div>
              <SessionsTable
                rows={sessions.rows}
                total={sessions.total}
                page={1}
                pageSize={Math.max(sessions.total, 1)}
                basePath={`/admin/users/${target.id}`}
                searchParams={{}}
                showUser={false}
                canRevoke={() => true}
                emptyText="Not signed in anywhere."
              />
            </section>
          ) : null}

          <section className="rounded-lg border bg-card">
            <h2 className="border-b px-5 py-3 font-medium">Activity</h2>
            {detail.activity.length === 0 ? (
              <p className="px-5 py-6 text-muted-foreground text-sm">Nothing recorded yet.</p>
            ) : (
              <ul className="divide-y text-sm">
                {detail.activity.map((entry) => (
                  <li key={entry.id} className="flex flex-wrap gap-x-3 px-5 py-2.5">
                    <span className="font-medium">{ACTION_LABELS[entry.action] ?? entry.action}</span>
                    <span className="text-muted-foreground">
                      {entry.actorUserId === target.id ? 'by them' : `by ${entry.actorName ?? 'the system'}`}
                    </span>
                    <span className="ml-auto text-muted-foreground" title={formatDateTime(entry.createdAt)}>
                      {timeAgo(entry.createdAt)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className="grid content-start gap-4 rounded-lg border bg-card p-5">
          <h2 className="font-medium">Access</h2>
          {canChangeRole && !isSelf ? (
            <div className="grid gap-2">
              <span className="text-muted-foreground text-sm">Role</span>
              <RoleSelect userId={target.id} current={targetRole} options={assignableRoles(viewer.role)} />
            </div>
          ) : (
            <p className="text-muted-foreground text-sm">
              {isSelf ? 'You can’t change your own role.' : 'Your role can’t change this person’s access.'}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {canBan ? (
              target.banned ? (
                <UnbanButton userId={target.id} name={target.name} />
              ) : (
                <BanDialog userId={target.id} name={target.name} />
              )
            ) : null}
            {targetIsStaff && canChangeRole && !isSelf ? (
              <RemoveStaffButton userId={target.id} name={target.name} />
            ) : null}
            {targetIsStaff && viewer.role === 'super_admin' && target.twoFactorEnabled ? (
              <ResetTwoFactorButton userId={target.id} name={target.name} />
            ) : null}
            {!targetIsStaff && can(viewer.role, 'impersonate') && !target.banned ? (
              <ImpersonateButton userId={target.id} name={target.name} />
            ) : null}
          </div>
        </aside>
      </div>
    </>
  );
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}
