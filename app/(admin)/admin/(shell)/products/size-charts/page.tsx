import type { Metadata } from 'next';
import { PageHeader } from '@/components/admin/page-header';
import { CatalogTabs } from '@/components/admin/products/catalog-tabs';
import { SizeChartEditor } from '@/components/admin/products/size-chart-editor';
import { NEW_SIZE_CHART } from '@/lib/catalog/defaults';
import { requirePermission } from '@/lib/authz';
import { listSizeCharts } from '@/lib/catalog/admin-queries';

export const metadata: Metadata = { title: 'Size charts' };

export default async function SizeChartsPage() {
  await requirePermission('catalog:manage');
  const charts = await listSizeCharts();
  return (
    <div className="max-w-5xl">
      <PageHeader title="Size charts" description="Pick one on each product; customers open it from the size picker." />
      <CatalogTabs active="/admin/products/size-charts" />
      <div className="grid gap-6">
        {charts.map((chart) => (
          <SizeChartEditor
            key={`${chart.id}-${chart.updatedAt.getTime()}`}
            initial={{
              id: chart.id,
              name: chart.name,
              unit: chart.unit === 'cm' ? 'cm' : 'in',
              columns: chart.columns,
              rows: chart.rows,
              howToMeasure: chart.howToMeasure ?? '',
            }}
          />
        ))}
        <div>
          <h2 className="mb-2 font-medium">New size chart</h2>
          <SizeChartEditor initial={NEW_SIZE_CHART} />
        </div>
      </div>
    </div>
  );
}
