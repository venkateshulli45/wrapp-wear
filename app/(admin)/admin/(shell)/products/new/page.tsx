import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHeader } from '@/components/admin/page-header';
import { ProductForm } from '@/components/admin/products/product-form';
import { emptyProductInput } from '@/lib/catalog/defaults';
import { requirePermission } from '@/lib/authz';
import { listCategoriesAdmin, listSizeCharts } from '@/lib/catalog/admin-queries';

export const metadata: Metadata = { title: 'Add product' };

export default async function NewProductPage() {
  await requirePermission('catalog:manage');
  const [categories, sizeCharts] = await Promise.all([listCategoriesAdmin(), listSizeCharts()]);
  return (
    <div className="max-w-5xl">
      <p className="mb-2 text-sm">
        <Link href="/admin/products" className="text-muted-foreground hover:text-foreground">
          Products
        </Link>
      </p>
      <PageHeader
        title="Add product"
        description="It saves as a draft. You add photos on the next screen, then publish."
      />
      <ProductForm initial={emptyProductInput()} categories={categories} sizeCharts={sizeCharts} />
    </div>
  );
}
