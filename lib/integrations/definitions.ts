import type { IntegrationMode, IntegrationProvider } from '@/lib/db/schema/admin';

/** What each external app needs (spec §3 Integrations). Client-safe: no secrets here. */

export type FieldDefinition = {
  key: string;
  label: string;
  hint?: string;
  pattern?: string;
  placeholder?: string;
};

export type IntegrationDefinition = {
  provider: IntegrationProvider;
  name: string;
  purpose: string;
  modeLabels: Record<IntegrationMode, string>;
  configFields: FieldDefinition[];
  secretFields: FieldDefinition[];
  webhookPath?: string;
  comingSoon?: boolean;
};

export const INTEGRATION_DEFINITIONS: Record<IntegrationProvider, IntegrationDefinition> = {
  cashfree: {
    provider: 'cashfree',
    name: 'Cashfree',
    purpose: 'Online payments (UPI, cards, net banking, wallets) and refunds.',
    modeLabels: { sandbox: 'Sandbox (test payments)', live: 'Live (real money)' },
    configFields: [{ key: 'appId', label: 'App ID', hint: 'From Cashfree dashboard, Developers, API keys.' }],
    secretFields: [
      { key: 'secretKey', label: 'Secret key' },
      {
        key: 'webhookSecret',
        label: 'Webhook secret',
        hint: 'Used to check that payment updates really come from Cashfree.',
      },
    ],
    webhookPath: '/api/webhooks/cashfree',
  },
  delhivery: {
    provider: 'delhivery',
    name: 'Delhivery',
    purpose: 'PIN code checks, shipping labels, tracking and return pickups.',
    modeLabels: { sandbox: 'Staging (test shipments)', live: 'Live (real parcels)' },
    configFields: [
      {
        key: 'pickupLocationName',
        label: 'Pickup location name',
        hint: 'Exactly as registered in Delhivery One, Settings, Pickup locations.',
      },
      { key: 'pickupPincode', label: 'Pickup PIN code', pattern: '[1-9][0-9]{5}', placeholder: '530017' },
    ],
    secretFields: [{ key: 'apiToken', label: 'API token' }],
  },
  sms: {
    provider: 'sms',
    name: 'SMS (mobile login codes)',
    purpose: 'One-time codes for customer sign-in by mobile number.',
    modeLabels: { sandbox: 'Test', live: 'Live' },
    configFields: [],
    secretFields: [],
    comingSoon: true,
  },
};

export const INTEGRATION_PROVIDERS = Object.keys(INTEGRATION_DEFINITIONS) as IntegrationProvider[];

export function isIntegrationProvider(value: string): value is IntegrationProvider {
  return value in INTEGRATION_DEFINITIONS;
}
