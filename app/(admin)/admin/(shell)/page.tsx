import type { Metadata } from 'next';
import { PageHeader } from '@/components/admin/page-header';
import { requirePermission } from '@/lib/authz';

export const metadata: Metadata = { title: 'Overview' };

export default async function AdminOverviewPage() {
  const staff = await requirePermission('dashboard:view');
  return <PageHeader title={`Hello, ${staff.name.split(' ')[0]}`} description="Today at Wrrap Wear." />;
}
