import type { Metadata } from 'next';
import { PageHeader } from '@/components/admin/page-header';
import { CatalogTabs } from '@/components/admin/products/catalog-tabs';
import { CategoryEditor } from '@/components/admin/products/category-editor';
import { requirePermission } from '@/lib/authz';
import { listCategoriesAdmin } from '@/lib/catalog/admin-queries';

export const metadata: Metadata = { title: 'Categories' };

export default async function CategoriesPage() {
  await requirePermission('catalog:manage');
  const categories = await listCategoriesAdmin();
  return (
    <div className="max-w-4xl">
      <PageHeader
        title="Categories"
        description="The chips customers use to browse, like Men's Shirts or Women's Kurtis."
      />
      <CatalogTabs active="/admin/products/categories" />
      <CategoryEditor categories={categories} />
    </div>
  );
}
