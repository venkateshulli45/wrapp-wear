import 'server-only';
import { isDeepStrictEqual } from 'node:util';
import type { AuditActor } from '@/lib/audit';
import { GuardError } from '@/lib/users/guards';
import { getSetting, type SettingKey, type SettingValue, SETTINGS, setSetting } from './index';

/** Validates every value first, then stores only the ones that changed (one audit row each). */
export async function saveSettings(
  values: { [K in SettingKey]?: SettingValue<K> },
  actor: AuditActor,
): Promise<{ changed: SettingKey[] }> {
  const entries = Object.entries(values) as [SettingKey, unknown][];
  const parsed = entries.map(([key, value]) => {
    const result = SETTINGS[key].schema.safeParse(value);
    if (!result.success) throw new GuardError(result.error.issues[0]?.message ?? `Check the ${key} values.`);
    return [key, result.data] as const;
  });

  const changed: SettingKey[] = [];
  for (const [key, value] of parsed) {
    const current = await getSetting(key);
    if (isDeepStrictEqual(current, value)) continue;
    await setSetting(key, value as never, actor);
    changed.push(key);
  }
  return { changed };
}
