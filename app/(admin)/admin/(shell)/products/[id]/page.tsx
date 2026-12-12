import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/admin/page-header';
import { ImageManager } from '@/components/admin/products/image-manager';
import { ProductForm } from '@/components/admin/products/product-form';
import { ProductStatusBadge } from '@/components/admin/products/product-status-badge';
import { PublishPanel } from '@/components/admin/products/publish-panel';
import { requirePermission } from '@/lib/authz';
import { getProductForEdit, listCategoriesAdmin, listSizeCharts } from '@/lib/catalog/admin-queries';
import { publishProblems } from '@/lib/catalog/rules';
import { paiseToRupeesInput } from '@/lib/money';

export const metadata: Metadata = { title: 'Edit product' };

export default async function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission('catalog:manage');
  const { id } = await params;
  const [found, categories, sizeCharts] = await Promise.all([
    getProductForEdit(id),
    listCategoriesAdmin(),
    listSizeCharts(),
  ]);
  if (!found) notFound();

  const problems = publishProblems({
    imageCount: found.images.length,
    pricePaise: found.pricePaise,
    mrpPaise: found.mrpPaise,
    description: found.description,
    variants: found.variants,
  });

  return (
    <div className="max-w-6xl">
      <p className="mb-2 text-sm">
        <Link href="/admin/products" className="text-muted-foreground hover:text-foreground">
          Products
        </Link>
      </p>
      <PageHeader title={found.name} description={<ProductStatusBadge status={found.status} />} />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="grid content-start gap-6">
          <ImageManager productId={found.id} images={found.images} />
          <ProductForm
            key={found.updatedAt.toISOString()}
            productId={found.id}
            categories={categories}
            sizeCharts={sizeCharts}
            initial={{
              name: found.name,
              categoryId: found.categoryId,
              sizeChartId: found.sizeChartId,
              description: found.description,
              fabricDetails: found.fabricDetails,
              washCare: found.washCare,
              mrpRupees: paiseToRupeesInput(found.mrpPaise),
              priceRupees: paiseToRupeesInput(found.pricePaise),
              isNewArrival: found.isNewArrival,
              isBestSeller: found.isBestSeller,
              hsnCode: found.hsnCode ?? '',
              gstRate: found.gstRate,
              weightGrams: found.weightGrams,
              variants: found.variants.map((variant) => ({
                id: variant.id,
                size: variant.size,
                color: variant.color,
                stockQty: variant.stockQty,
                loadedStockQty: variant.stockQty,
                priceOverrideRupees:
                  variant.priceOverridePaise === null ? '' : paiseToRupeesInput(variant.priceOverridePaise),
                isActive: variant.isActive,
              })),
            }}
          />
        </div>
        <aside className="grid content-start gap-4">
          <PublishPanel productId={found.id} slug={found.slug} status={found.status} problems={problems} />
        </aside>
      </div>
    </div>
  );
}
