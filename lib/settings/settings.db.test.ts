import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/lib/db';
import { appSetting, auditLog } from '@/lib/db/schema';
import { getSetting, SETTINGS, setSetting } from './index';

describe('settings (db)', () => {
  beforeEach(async () => {
    await db.delete(appSetting);
    await db.delete(auditLog).where(eq(auditLog.action, 'setting.updated'));
  });

  it('returns the default when nothing is stored', async () => {
    expect(await getSetting('store.returns')).toEqual(SETTINGS['store.returns'].default);
  });

  it('stores a value and audits the change', async () => {
    const cod = { enabled: false, maxOrderPaise: 300000, extraFeePaise: 2500 };
    await setSetting('store.cod', cod, { userId: null, ip: '127.0.0.1' });

    expect(await getSetting('store.cod')).toEqual(cod);
    const rows = await db.select().from(auditLog).where(eq(auditLog.action, 'setting.updated'));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      entityType: 'setting',
      entityId: 'store.cod',
      before: SETTINGS['store.cod'].default,
      after: cod,
      ip: '127.0.0.1',
    });
  });

  it('rejects invalid values without storing them', async () => {
    await expect(
      setSetting('security.sessions', { customerLifetimeDays: 0 } as never, { userId: null }),
    ).rejects.toThrow();
    expect(await getSetting('security.sessions')).toEqual(SETTINGS['security.sessions'].default);
  });
});
