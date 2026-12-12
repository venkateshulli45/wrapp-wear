import type { Metadata } from 'next';
import Link from 'next/link';
import { type Column, DataTable } from '@/components/admin/data-table';
import { PageHeader } from '@/components/admin/page-header';
import { StatusBadge } from '@/components/admin/status-badge';
import { InviteStaffDialog } from '@/components/admin/users/invite-staff-dialog';
import { AccountStatus, RoleBadge } from '@/components/admin/users/role-badge';
import { RevokeInviteButton } from '@/components/admin/users/user-controls';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { requirePermission } from '@/lib/authz';
import { formatDateTime, formatINR } from '@/lib/format';
import { can } from '@/lib/permissions';
import { timeAgo } from '@/lib/relative-time';
import { CUSTOMERS_PAGE_SIZE, listCustomers, listPendingInvites, listStaff } from '@/lib/users/queries';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'Users' };

type Params = Record<string, string | string[] | undefined>;
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export default async function UsersPage({ searchParams }: { searchParams: Promise<Params> }) {
  const staff = await requirePermission('customers:view');
  const params = await searchParams;
  const canSeeStaff = can(staff.role, 'staff:manage');
  const tab = canSeeStaff && one(params.tab) !== 'customers' ? 'staff' : 'customers';

  return (
    <>
      <PageHeader
        title="Users"
        description="Who can use the admin, and the customers who shop with you."
        actions={tab === 'staff' ? <InviteStaffDialog actorRole={staff.role} /> : null}
      />
      {canSeeStaff ? (
        <nav aria-label="User type" className="mb-5 flex gap-1 border-b">
          {(['staff', 'customers'] as const).map((key) => (
            <Link
              key={key}
              href={key === 'staff' ? '/admin/users' : '/admin/users?tab=customers'}
              aria-current={tab === key ? 'page' : undefined}
              className={cn(
                '-mb-px border-b-2 px-3 py-2 text-sm',
                tab === key
                  ? 'border-primary font-medium text-foreground'
                  : 'border-transparent text-muted-foreground hover:text-foreground',
              )}
            >
              {key === 'staff' ? 'Staff' : 'Customers'}
            </Link>
          ))}
        </nav>
      ) : null}
      {tab === 'staff' ? <StaffTab /> : <CustomersTab params={params} />}
    </>
  );
}

async function StaffTab() {
  const [members, invites] = await Promise.all([listStaff(), listPendingInvites()]);
  type Member = (typeof members)[number];
  const columns: Column<Member>[] = [
    {
      key: 'name',
      header: 'Name',
      cell: (row) => (
        <Link href={`/admin/users/${row.id}`} className="font-medium hover:underline">
          {row.name}
          <span className="block font-normal text-muted-foreground text-xs">{row.email}</span>
        </Link>
      ),
    },
    { key: 'role', header: 'Role', cell: (row) => <RoleBadge role={row.role} /> },
    {
      key: '2fa',
      header: 'Two-step',
      cell: (row) => (
        <StatusBadge tone={row.twoFactorEnabled ? 'success' : 'action'}>
          {row.twoFactorEnabled ? 'On' : 'Off'}
        </StatusBadge>
      ),
    },
    { key: 'status', header: 'Status', cell: (row) => <AccountStatus banned={row.banned} /> },
    { key: 'login', header: 'Last sign-in', cell: (row) => timeAgo(row.lastLoginAt) },
  ];

  return (
    <div className="grid gap-6">
      {invites.length > 0 ? (
        <section className="rounded-lg border bg-card">
          <h2 className="border-b px-4 py-3 font-medium text-sm">Waiting to accept</h2>
          <ul className="divide-y">
            {invites.map((invite) => {
              const expired = invite.expiresAt.getTime() < Date.now();
              return (
                <li key={invite.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-sm">
                  <span className="min-w-0 flex-1 truncate">{invite.email}</span>
                  <RoleBadge role={invite.role} />
                  <span className="text-muted-foreground text-xs">
                    {expired ? 'Expired' : `Expires ${formatDateTime(invite.expiresAt)}`}
                  </span>
                  <span className="text-muted-foreground text-xs">
                    {invite.invitedByName ? `Invited by ${invite.invitedByName}` : ''}
                  </span>
                  <RevokeInviteButton id={invite.id} email={invite.email} />
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
      <DataTable
        columns={columns}
        rows={members}
        rowKey={(row) => row.id}
        total={members.length}
        page={1}
        pageSize={Math.max(members.length, 1)}
        basePath="/admin/users"
        searchParams={{}}
        emptyText="No staff yet. Invite someone to get started."
      />
    </div>
  );
}

async function CustomersTab({ params }: { params: Params }) {
  const q = one(params.q)?.trim() || undefined;
  const page = Math.max(1, Number(one(params.page)) || 1);
  const { rows, total } = await listCustomers({ q, page });
  type Customer = (typeof rows)[number];
  const columns: Column<Customer>[] = [
    {
      key: 'name',
      header: 'Customer',
      cell: (row) => (
        <Link href={`/admin/users/${row.id}`} className="font-medium hover:underline">
          {row.name}
          <span className="block font-normal text-muted-foreground text-xs">{row.email}</span>
        </Link>
      ),
    },
    {
      key: 'mobile',
      header: 'Mobile',
      cell: (row) => row.phoneNumber ?? <span className="text-muted-foreground">—</span>,
    },
    { key: 'orders', header: 'Orders', cell: (row) => row.orders, className: 'text-right' },
    { key: 'value', header: 'Delivered value', cell: (row) => formatINR(row.lifetimePaise), className: 'text-right' },
    { key: 'login', header: 'Last sign-in', cell: (row) => timeAgo(row.lastLoginAt) },
    { key: 'status', header: 'Status', cell: (row) => <AccountStatus banned={row.banned} /> },
  ];

  return (
    <div className="grid gap-4">
      <form className="flex max-w-md gap-2" role="search">
        <input type="hidden" name="tab" value="customers" />
        <Input
          name="q"
          type="search"
          defaultValue={q}
          placeholder="Name, email or mobile"
          aria-label="Search customers"
        />
        <Button type="submit" variant="outline">
          Search
        </Button>
      </form>
      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(row) => row.id}
        total={total}
        page={page}
        pageSize={CUSTOMERS_PAGE_SIZE}
        basePath="/admin/users"
        searchParams={{ ...params, tab: 'customers' }}
        emptyText={q ? `No customers match “${q}”.` : 'No customers yet.'}
      />
    </div>
  );
}
