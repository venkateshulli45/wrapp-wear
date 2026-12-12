import 'server-only';
import { eq } from 'drizzle-orm';
import { type AuditActor, recordAudit } from '@/lib/audit';
import { db } from '@/lib/db';
import { appSetting } from '@/lib/db/schema';
import { parseSetting, SETTINGS, type SettingKey, type SettingValue } from './schemas';

export { parseSetting, SETTINGS, type SettingKey, type SettingValue } from './schemas';

export async function getSetting<K extends SettingKey>(key: K): Promise<SettingValue<K>> {
  const [row] = await db.select({ value: appSetting.value }).from(appSetting).where(eq(appSetting.key, key));
  return parseSetting(key, row?.value);
}

/** Validate, store and audit one setting. Throws a ZodError for invalid values. */
export async function setSetting<K extends SettingKey>(
  key: K,
  value: SettingValue<K>,
  actor: AuditActor,
): Promise<void> {
  const next = SETTINGS[key].schema.parse(value);
  await db.transaction(async (tx) => {
    const [current] = await tx.select({ value: appSetting.value }).from(appSetting).where(eq(appSetting.key, key));
    await tx
      .insert(appSetting)
      .values({ key, value: next, updatedBy: actor.userId })
      .onConflictDoUpdate({
        target: appSetting.key,
        set: { value: next, updatedBy: actor.userId, updatedAt: new Date() },
      });
    await recordAudit(tx, {
      actor,
      action: 'setting.updated',
      entityType: 'setting',
      entityId: key,
      before: parseSetting(key, current?.value),
      after: next,
    });
  });
}
