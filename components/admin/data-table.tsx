import Link from 'next/link';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';

export type Column<Row> = {
  key: string;
  header: React.ReactNode;
  cell: (row: Row) => React.ReactNode;
  className?: string;
};

export type SearchParams = Record<string, string | string[] | undefined>;

export function pageHref(basePath: string, searchParams: SearchParams, page: number) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(searchParams)) {
    if (key === 'page' || value === undefined) continue;
    for (const item of Array.isArray(value) ? value : [value]) params.append(key, item);
  }
  if (page > 1) params.set('page', String(page));
  const query = params.toString();
  return query ? `${basePath}?${query}` : basePath;
}

/** Server-rendered table with page links that keep the current filters. */
export function DataTable<Row>({
  columns,
  rows,
  rowKey,
  total,
  page,
  pageSize,
  basePath,
  searchParams,
  emptyText,
}: {
  columns: Column<Row>[];
  rows: Row[];
  rowKey: (row: Row) => string;
  total: number;
  page: number;
  pageSize: number;
  basePath: string;
  searchParams: SearchParams;
  emptyText: string;
}) {
  return (
    <div className="overflow-hidden rounded-lg border bg-card">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/60 hover:bg-muted/60">
            {columns.map((column) => (
              <TableHead key={column.key} className={cn('h-9 text-xs', column.className)}>
                {column.header}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length === 0 ? (
            <TableRow>
              <TableCell colSpan={columns.length} className="py-10 text-center text-muted-foreground">
                {emptyText}
              </TableCell>
            </TableRow>
          ) : (
            rows.map((row) => (
              <TableRow key={rowKey(row)}>
                {columns.map((column) => (
                  <TableCell key={column.key} className={cn('py-2.5', column.className)}>
                    {column.cell(row)}
                  </TableCell>
                ))}
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
      <TablePagination total={total} page={page} pageSize={pageSize} basePath={basePath} searchParams={searchParams} />
    </div>
  );
}

/** "1–25 of 80" with Previous/Next links that keep the current filters. Renders nothing for one page. */
export function TablePagination({
  total,
  page,
  pageSize,
  basePath,
  searchParams,
}: {
  total: number;
  page: number;
  pageSize: number;
  basePath: string;
  searchParams: SearchParams;
}) {
  if (total <= pageSize) return null;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const first = (page - 1) * pageSize + 1;
  const last = Math.min(total, page * pageSize);
  return (
    <div className="flex items-center justify-between border-t px-4 py-2.5 text-muted-foreground text-sm">
      <span>
        {first}–{last} of {total}
      </span>
      <div className="flex gap-1">
        <PageLink href={pageHref(basePath, searchParams, page - 1)} disabled={page <= 1}>
          Previous
        </PageLink>
        <PageLink href={pageHref(basePath, searchParams, page + 1)} disabled={page >= pages}>
          Next
        </PageLink>
      </div>
    </div>
  );
}

function PageLink({ href, disabled, children }: { href: string; disabled: boolean; children: React.ReactNode }) {
  if (disabled) return <span className="rounded-md px-3 py-1 opacity-40">{children}</span>;
  return (
    <Link href={href} className="rounded-md px-3 py-1 text-foreground hover:bg-muted">
      {children}
    </Link>
  );
}
