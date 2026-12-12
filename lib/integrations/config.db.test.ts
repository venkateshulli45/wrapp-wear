import { and, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/lib/db';
import { auditLog, integration } from '@/lib/db/schema';
import { createUser } from '@/test/fixtures';
import { clearIntegrationCache, getIntegrationCredentials, getIntegrationState, saveIntegrationCore } from './config';

async function ctx() {
  const sa = await createUser({ role: 'super_admin' });
  return { staff: { id: sa.id, role: 'super_admin' as const }, actor: { userId: sa.id } };
}

describe('integration settings (db)', () => {
  beforeEach(async () => {
    await db.delete(integration);
    clearIntegrationCache();
  });

  it('stores secrets only as ciphertext and shows hints', async () => {
    const c = await ctx();
    await saveIntegrationCore(c, {
      provider: 'cashfree',
      mode: 'sandbox',
      isEnabled: true,
      config: { appId: 'TEST123' },
      secrets: { secretKey: 'cfsk_ma_test_abcd1a2b', webhookSecret: 'whsec_9z9z' },
    });

    const [row] = await db.select().from(integration).where(eq(integration.provider, 'cashfree'));
    expect(row.secretsCiphertext).toMatch(/^v1:/);
    expect(row.secretsCiphertext).not.toContain('cfsk_ma_test');
    const state = await getIntegrationState('cashfree');
    expect(state.secretHints).toEqual({ secretKey: '••••1a2b', webhookSecret: '••••9z9z' });
    expect(JSON.stringify(state)).not.toContain('cfsk_ma_test');
  });

  it('keeps a stored secret when its field is left blank', async () => {
    const c = await ctx();
    const base = { provider: 'cashfree' as const, mode: 'sandbox' as const, isEnabled: true, config: { appId: 'A1' } };
    await saveIntegrationCore(c, { ...base, secrets: { secretKey: 'first-secret-1111', webhookSecret: 'hook-2222' } });
    await saveIntegrationCore(c, { ...base, secrets: { secretKey: '', webhookSecret: 'hook-3333' } });

    const creds = await getIntegrationCredentials('cashfree');
    expect(creds?.secrets).toEqual({ secretKey: 'first-secret-1111', webhookSecret: 'hook-3333' });
  });

  it('never writes secret values to the audit log', async () => {
    const c = await ctx();
    await saveIntegrationCore(c, {
      provider: 'delhivery',
      mode: 'sandbox',
      isEnabled: false,
      config: { pickupLocationName: 'Wrrap Wear VSKP', pickupPincode: '530017' },
      secrets: { apiToken: 'dlv-token-secret-value' },
    });
    const rows = await db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.action, 'integration.updated'), eq(auditLog.entityId, 'delhivery')));
    expect(rows.length).toBeGreaterThan(0);
    expect(JSON.stringify(rows)).not.toContain('dlv-token-secret-value');
    expect(rows.at(-1)?.after).toMatchObject({ credentialsReplaced: ['apiToken'] });
  });

  it('refuses to turn an app on without its keys', async () => {
    const c = await ctx();
    await expect(
      saveIntegrationCore(c, {
        provider: 'cashfree',
        mode: 'sandbox',
        isEnabled: true,
        config: { appId: 'A1' },
        secrets: {},
      }),
    ).rejects.toThrow('Fill in Secret key and Webhook secret before turning Cashfree on.');
  });

  it('hides disabled apps from checkout code', async () => {
    const c = await ctx();
    await saveIntegrationCore(c, {
      provider: 'delhivery',
      mode: 'sandbox',
      isEnabled: false,
      config: { pickupLocationName: 'VSKP', pickupPincode: '530017' },
      secrets: { apiToken: 'token-1234' },
    });
    expect(await getIntegrationCredentials('delhivery')).toBeNull();
  });

  it('treats unreadable keys as off and says so', async () => {
    const c = await ctx();
    await saveIntegrationCore(c, {
      provider: 'delhivery',
      mode: 'sandbox',
      isEnabled: true,
      config: { pickupLocationName: 'VSKP', pickupPincode: '530017' },
      secrets: { apiToken: 'token-1234' },
    });
    await db
      .update(integration)
      .set({ secretsCiphertext: 'v1:AAAA:BBBB:CCCC' })
      .where(eq(integration.provider, 'delhivery'));
    clearIntegrationCache();

    expect(await getIntegrationCredentials('delhivery')).toBeNull();
    expect((await getIntegrationState('delhivery')).readable).toBe(false);
  });

  it('rejects SMS for now', async () => {
    const c = await ctx();
    await expect(
      saveIntegrationCore(c, { provider: 'sms', mode: 'sandbox', isEnabled: true, config: {}, secrets: {} }),
    ).rejects.toThrow('SMS isn’t available yet.');
  });
});
