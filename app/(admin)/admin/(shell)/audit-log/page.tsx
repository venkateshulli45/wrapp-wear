import { ChevronRight } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { AUDIT_ACTION_LABELS } from '@/components/admin/audit-labels';
import { TablePagination } from '@/components/admin/data-table';
import { JsonDiff } from '@/components/admin/json-diff';
import { PageHeader } from '@/components/admin/page-header';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { AUDIT_ACTION_GROUPS, AUDIT_PAGE_SIZE, listAuditActors, listAuditEntries } from '@/lib/audit-queries';
import { requirePermission } from '@/lib/authz';
import { formatDateTime, formatIp } from '@/lib/format';
import { parseOrderFilters } from '@/lib/orders/filters';

export const metadata: Metadata = { title: 'Audit log' };

type Params = Record<string, string | string[] | undefined>;
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value)?.trim() || undefined;
const selectClass =
  'h-9 w-full rounded-md border border-input bg-card px-2 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';
const ENTITY_LINKS: Record<string, (id: string) => string> = {
  order: (id) => `/admin/orders/${id}`,
  user: (id) => `/admin/users/${id}`,
  integration: (id) => `/admin/settings/integrations/${id}`,
};

export default async function AuditLogPage({ searchParams }: { searchParams: Promise<Params> }) {
  await requirePermission('audit:view');
  const params = await searchParams;
  // Reuse the order filters' India-time date parsing for from/to.
  const dates = parseOrderFilters({ from: params.from, to: params.to });
  const filters = {
    page: Math.max(1, Number(one(params.page)) || 1),
    actorId: one(params.actor),
    actionPrefix: one(params.action),
    entityId: one(params.entity),
    from: dates.from,
    to: dates.to,
  };
  const [{ rows, total }, actors] = await Promise.all([listAuditEntries(filters), listAuditActors()]);

  return (
    <>
      <PageHeader title="Audit log" description="Every change made in the admin: who, what, when and from where." />
      <form className="mb-4 grid gap-3 rounded-lg border bg-card p-4 sm:grid-cols-2 lg:grid-cols-[repeat(5,minmax(0,1fr))_auto]">
        <div className="grid gap-1.5">
          <Label htmlFor="actor" className="text-xs">
            Who
          </Label>
          <select id="actor" name="actor" defaultValue={filters.actorId ?? ''} className={selectClass}>
            <option value="">Anyone</option>
            {actors.map((actor) => (
              <option key={actor.id} value={actor.id}>
                {actor.name}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="action" className="text-xs">
            What
          </Label>
          <select id="action" name="action" defaultValue={filters.actionPrefix ?? ''} className={selectClass}>
            <option value="">Everything</option>
            {AUDIT_ACTION_GROUPS.map((group) => (
              <option key={group.prefix} value={group.prefix}>
                {group.label}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="entity" className="text-xs">
            Record ID
          </Label>
          <Input
            id="entity"
            name="entity"
            defaultValue={filters.entityId}
            className="h-9"
            placeholder="Order or user ID"
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="from" className="text-xs">
            From
          </Label>
          <Input id="from" name="from" type="date" defaultValue={one(params.from)} className="h-9" />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="to" className="text-xs">
            To
          </Label>
          <Input id="to" name="to" type="date" defaultValue={one(params.to)} className="h-9" />
        </div>
        <div className="flex items-end gap-2">
          <Button type="submit" variant="outline" className="h-9">
            Apply
          </Button>
          <Button asChild variant="ghost" className="h-9">
            <Link href="/admin/audit-log">Reset</Link>
          </Button>
        </div>
      </form>

      <div className="overflow-hidden rounded-lg border bg-card">
        {rows.length === 0 ? (
          <p className="px-5 py-10 text-center text-muted-foreground text-sm">Nothing recorded for these filters.</p>
        ) : (
          <ul className="divide-y">
            {rows.map((row) => {
              const link = row.entityId && ENTITY_LINKS[row.entityType]?.(row.entityId);
              return (
                <li key={row.id}>
                  <details className="group">
                    <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 text-sm hover:bg-muted/50 [&::-webkit-details-marker]:hidden">
                      <ChevronRight
                        className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90"
                        aria-hidden
                      />
                      <span className="min-w-48 font-medium">{AUDIT_ACTION_LABELS[row.action] ?? row.action}</span>
                      <span className="text-muted-foreground">{row.actorName ?? 'Automatic'}</span>
                      <span className="ml-auto text-muted-foreground tabular-nums">
                        {formatDateTime(row.createdAt)}
                      </span>
                    </summary>
                    <div className="grid gap-3 border-t bg-muted/30 px-5 py-4 pl-13">
                      <p className="text-muted-foreground text-xs">
                        {row.entityType}
                        {row.entityId ? ' ' : ''}
                        {link ? (
                          <Link href={link} className="text-primary hover:underline">
                            {row.entityId}
                          </Link>
                        ) : (
                          row.entityId
                        )}
                        {row.ip ? `, from ${formatIp(row.ip)}` : ''}
                      </p>
                      <JsonDiff before={row.before} after={row.after} />
                    </div>
                  </details>
                </li>
              );
            })}
          </ul>
        )}
        <TablePagination
          total={total}
          page={filters.page}
          pageSize={AUDIT_PAGE_SIZE}
          basePath="/admin/audit-log"
          searchParams={params}
        />
      </div>
    </>
  );
}
