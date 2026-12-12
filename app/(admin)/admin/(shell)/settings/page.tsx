import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHeader } from '@/components/admin/page-header';
import { RolesMatrix } from '@/components/admin/settings/roles-matrix';
import { SecuritySettingsForm } from '@/components/admin/settings/security-form';
import { StoreSettingsForm } from '@/components/admin/settings/store-form';
import { requirePermission } from '@/lib/authz';
import { paiseToRupeesInput } from '@/lib/money';
import { can, type Permission } from '@/lib/permissions';
import { getSetting } from '@/lib/settings';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'Settings' };

const TABS: { key: string; label: string; permission: Permission }[] = [
  { key: 'store', label: 'Store', permission: 'settings:store' },
  { key: 'security', label: 'Security', permission: 'settings:security' },
  { key: 'integrations', label: 'External apps', permission: 'settings:integrations' },
  { key: 'roles', label: 'Roles', permission: 'settings:store' },
];

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const staff = await requirePermission('settings:store');
  const allowed = TABS.filter((tab) => can(staff.role, tab.permission));
  const { tab: requested } = await searchParams;
  const tab = allowed.find((item) => item.key === requested)?.key ?? 'store';

  return (
    <>
      <PageHeader
        title="Settings"
        description="How the store runs, who can sign in for how long, and connected apps."
      />
      <nav aria-label="Settings sections" className="mb-6 flex gap-1 border-b">
        {allowed.map((item) => (
          <Link
            key={item.key}
            href={item.key === 'store' ? '/admin/settings' : `/admin/settings?tab=${item.key}`}
            aria-current={tab === item.key ? 'page' : undefined}
            className={cn(
              '-mb-px border-b-2 px-3 py-2 text-sm',
              tab === item.key
                ? 'border-primary font-medium text-foreground'
                : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            {item.label}
          </Link>
        ))}
      </nav>
      {tab === 'store' ? <StoreTab /> : null}
      {tab === 'security' ? <SecurityTab has2fa={staff.twoFactorEnabled} /> : null}
      {tab === 'integrations' ? <IntegrationsTab /> : null}
      {tab === 'roles' ? <RolesMatrix /> : null}
    </>
  );
}

async function StoreTab() {
  const [general, cod, discount, returns] = await Promise.all([
    getSetting('store.general'),
    getSetting('store.cod'),
    getSetting('store.prepaid_discount'),
    getSetting('store.returns'),
  ]);
  return (
    <StoreSettingsForm
      initial={{
        ...general,
        codEnabled: cod.enabled,
        codMaxOrderRupees: paiseToRupeesInput(cod.maxOrderPaise),
        codExtraFeeRupees: paiseToRupeesInput(cod.extraFeePaise),
        prepaidDiscountEnabled: discount.enabled,
        prepaidDiscountPercent: String(discount.percent),
        returnWindowDays: String(returns.windowDays),
        autoRefundOnPickup: returns.autoRefundOnPickup,
      }}
    />
  );
}

async function SecurityTab({ has2fa }: { has2fa: boolean }) {
  const [sessions, required] = await Promise.all([
    getSetting('security.sessions'),
    getSetting('security.staff_2fa_required'),
  ]);
  return (
    <SecuritySettingsForm
      actorHas2fa={has2fa}
      initial={{
        customerLifetimeDays: String(sessions.customerLifetimeDays),
        staffLifetimeHours: String(sessions.staffLifetimeHours),
        staffIdleMinutes: String(sessions.staffIdleMinutes),
        maxStaffSessions: String(sessions.maxStaffSessions),
        staff2faRequired: required,
      }}
    />
  );
}

function IntegrationsTab() {
  return <p className="text-muted-foreground text-sm">External apps are set up in the next step.</p>;
}
