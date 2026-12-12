import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/admin/page-header';
import { IntegrationForm } from '@/components/admin/settings/integration-form';
import { IntegrationStatus } from '@/components/admin/settings/integration-status';
import { requirePermission } from '@/lib/authz';
import { getEnv } from '@/lib/env';
import { formatDateTime } from '@/lib/format';
import { getIntegrationState } from '@/lib/integrations/config';
import { INTEGRATION_DEFINITIONS, isIntegrationProvider } from '@/lib/integrations/definitions';

export const metadata: Metadata = { title: 'External app' };

export default async function IntegrationPage({ params }: { params: Promise<{ provider: string }> }) {
  await requirePermission('settings:integrations');
  const { provider } = await params;
  if (!isIntegrationProvider(provider) || INTEGRATION_DEFINITIONS[provider].comingSoon) notFound();
  const definition = INTEGRATION_DEFINITIONS[provider];
  const state = await getIntegrationState(provider);

  return (
    <div className="max-w-4xl">
      <p className="mb-2 text-sm">
        <Link href="/admin/settings?tab=integrations" className="text-muted-foreground hover:text-foreground">
          External apps
        </Link>
      </p>
      <PageHeader
        title={definition.name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <IntegrationStatus state={state} />
            <span>{definition.purpose}</span>
          </span>
        }
      />
      {state.lastTestedAt ? (
        <p className={state.lastTestOk ? 'mb-4 text-[var(--success)] text-sm' : 'mb-4 text-destructive text-sm'}>
          Last connection test {formatDateTime(state.lastTestedAt)}: {state.lastTestMessage}
        </p>
      ) : null}
      <IntegrationForm
        definition={definition}
        state={state}
        webhookUrl={definition.webhookPath ? `${getEnv().BETTER_AUTH_URL}${definition.webhookPath}` : undefined}
      />
    </div>
  );
}
