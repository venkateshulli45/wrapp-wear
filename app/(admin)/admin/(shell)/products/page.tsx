import { Plus } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ProductImage } from '@/components/product-image';
import { type Column, DataTable } from '@/components/admin/data-table';
import { PageHeader } from '@/components/admin/page-header';
import { CatalogTabs } from '@/components/admin/products/catalog-tabs';
import { ProductStatusBadge } from '@/components/admin/products/product-status-badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { requirePermission } from '@/lib/authz';
import { ADMIN_PRODUCTS_PAGE_SIZE, listAdminProducts } from '@/lib/catalog/admin-queries';
import type { ProductStatus } from '@/lib/db/schema/catalog';
import { formatINR } from '@/lib/format';
import { timeAgo } from '@/lib/relative-time';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'Products' };

type Params = Record<string, string | string[] | undefined>;
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value)?.trim() || undefined;
const TABS: { key: ProductStatus | 'all'; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'active', label: 'Live' },
  { key: 'draft', label: 'Drafts' },
  { key: 'archived', label: 'Hidden' },
];

export default async function ProductsPage({ searchParams }: { searchParams: Promise<Params> }) {
  await requirePermission('catalog:manage');
  const params = await searchParams;
  const status = TABS.find((tab) => tab.key === one(params.status) && tab.key !== 'all')?.key as
    | ProductStatus
    | undefined;
  const q = one(params.q);
  const pageNumber = Number(one(params.page));
  const page = Number.isSafeInteger(pageNumber) && pageNumber > 0 ? pageNumber : 1;
  const { rows, total, statusCounts } = await listAdminProducts({ status, q, page });
  type Row = (typeof rows)[number];

  const columns: Column<Row>[] = [
    {
      key: 'product',
      header: 'Product',
      cell: (row) => (
        <Link href={`/admin/products/${row.id}`} className="flex items-center gap-3 hover:underline">
          <span className="relative size-12 shrink-0 overflow-hidden rounded-md bg-muted">
            <ProductImage src={row.imageUrl} alt="" sizes="48px" />
          </span>
          <span>
            <span className="font-medium">{row.name}</span>
            <span className="block text-muted-foreground text-xs">{row.categoryName ?? 'No category'}</span>
          </span>
        </Link>
      ),
    },
    {
      key: 'price',
      header: 'Price',
      cell: (row) => (
        <span className="tabular-nums">
          {formatINR(row.pricePaise)}
          {row.mrpPaise > row.pricePaise ? (
            <span className="ml-1.5 text-muted-foreground text-xs line-through">{formatINR(row.mrpPaise)}</span>
          ) : null}
        </span>
      ),
    },
    {
      key: 'stock',
      header: 'In stock',
      cell: (row) => (row.stock === 0 ? <span className="text-destructive">Sold out</span> : row.stock),
    },
    { key: 'status', header: 'Status', cell: (row) => <ProductStatusBadge status={row.status} /> },
    { key: 'updated', header: 'Updated', cell: (row) => timeAgo(row.updatedAt) },
  ];
  const all = Object.values(statusCounts).reduce((sum, value) => sum + (value ?? 0), 0);

  return (
    <>
      <PageHeader
        title="Products"
        description="Create products as drafts, add photos and stock, then publish them to the store."
        actions={
          <Button asChild>
            <Link href="/admin/products/new">
              <Plus className="size-4" />
              Add product
            </Link>
          </Button>
        }
      />
      <CatalogTabs active="/admin/products" />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <nav aria-label="Product status" className="flex gap-1 rounded-lg bg-muted p-1">
          {TABS.map((tab) => {
            const active = (status ?? 'all') === tab.key;
            const value = tab.key === 'all' ? all : (statusCounts[tab.key] ?? 0);
            return (
              <Link
                key={tab.key}
                href={tab.key === 'all' ? '/admin/products' : `/admin/products?status=${tab.key}`}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'rounded-md px-3 py-1.5 text-sm',
                  active ? 'bg-card font-medium shadow-sm' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {tab.label} <span className="text-muted-foreground tabular-nums">{value}</span>
              </Link>
            );
          })}
        </nav>
        <form className="flex w-full max-w-sm gap-2" role="search">
          {status ? <input type="hidden" name="status" value={status} /> : null}
          <Input name="q" type="search" defaultValue={q} placeholder="Product name" aria-label="Search products" />
          <Button type="submit" variant="outline">
            Search
          </Button>
        </form>
      </div>
      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(row) => row.id}
        total={total}
        page={page}
        pageSize={ADMIN_PRODUCTS_PAGE_SIZE}
        basePath="/admin/products"
        searchParams={params}
        emptyText={q ? `No products match “${q}”.` : 'No products here yet. Add your first product.'}
      />
    </>
  );
}
