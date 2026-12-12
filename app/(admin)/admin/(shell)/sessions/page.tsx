import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHeader } from '@/components/admin/page-header';
import { BulkSignOutButton } from '@/components/admin/sessions/session-controls';
import { SessionsTable } from '@/components/admin/sessions/sessions-table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { requirePermission } from '@/lib/authz';
import { canManageRole, isRole } from '@/lib/permissions';
import { listActiveSessions, SESSIONS_PAGE_SIZE, type SessionScope } from '@/lib/sessions/queries';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'Sessions' };

type Params = Record<string, string | string[] | undefined>;
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
const SCOPES: { key: SessionScope; label: string }[] = [
  { key: 'all', label: 'Everyone' },
  { key: 'staff', label: 'Staff' },
  { key: 'customers', label: 'Customers' },
];

export default async function SessionsPage({ searchParams }: { searchParams: Promise<Params> }) {
  const staff = await requirePermission('sessions:manage');
  const params = await searchParams;
  const scope = (SCOPES.find((item) => item.key === one(params.scope))?.key ?? 'all') as SessionScope;
  const q = one(params.q)?.trim() || undefined;
  const page = Math.max(1, Number(one(params.page)) || 1);
  const { rows, total } = await listActiveSessions({ scope, q, page, currentSessionId: staff.sessionId });

  return (
    <>
      <PageHeader
        title="Sessions"
        description={
          <>
            Everyone signed in right now, on which device. Time limits for staff are under{' '}
            <Link href="/admin/settings?tab=security" className="text-primary underline-offset-4 hover:underline">
              Settings, Security
            </Link>
            .
          </>
        }
        actions={
          <>
            <BulkSignOutButton scope="staff" />
            <BulkSignOutButton scope="customers" />
          </>
        }
      />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <nav aria-label="Who" className="flex gap-1 rounded-lg bg-muted p-1">
          {SCOPES.map((item) => (
            <Link
              key={item.key}
              href={item.key === 'all' ? '/admin/sessions' : `/admin/sessions?scope=${item.key}`}
              aria-current={scope === item.key ? 'page' : undefined}
              className={cn(
                'rounded-md px-3 py-1.5 text-sm',
                scope === item.key ? 'bg-card font-medium shadow-sm' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <form className="flex w-full max-w-sm gap-2" role="search">
          {scope !== 'all' ? <input type="hidden" name="scope" value={scope} /> : null}
          <Input name="q" type="search" defaultValue={q} placeholder="Name, email or IP" aria-label="Search sessions" />
          <Button type="submit" variant="outline">
            Search
          </Button>
        </form>
      </div>
      <SessionsTable
        rows={rows}
        total={total}
        page={page}
        pageSize={SESSIONS_PAGE_SIZE}
        basePath="/admin/sessions"
        searchParams={params}
        canRevoke={(row) => row.userId === staff.id || (isRole(row.role) && canManageRole(staff.role, row.role))}
        emptyText={q ? `No one signed in matches “${q}”.` : 'No one is signed in.'}
      />
    </>
  );
}
