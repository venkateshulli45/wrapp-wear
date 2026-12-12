import { z } from 'zod';
import { DEFAULT_SESSION_POLICY } from '@/lib/sessions/policy';

/**
 * Every admin-editable setting: its key, zod schema and default (spec §2 app_setting).
 * Money is in paise. Pure module so forms can reuse the schemas.
 */

const rupeesCap = 10_00_000_00; // ₹10 lakh in paise

export const storeGeneralSchema = z.object({
  storeName: z.string().trim().min(1).max(80),
  supportEmail: z.union([z.literal(''), z.email()]),
  supportPhone: z.union([z.literal(''), z.string().regex(/^\+?[0-9 ]{10,15}$/, 'Enter a valid phone number')]),
  gstin: z.union([
    z.literal(''),
    z
      .string()
      .toUpperCase()
      .regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, 'Enter a valid 15-character GSTIN'),
  ]),
});

export const storeCodSchema = z.object({
  enabled: z.boolean(),
  maxOrderPaise: z.int().min(0).max(rupeesCap),
  extraFeePaise: z.int().min(0).max(100_000),
});

export const prepaidDiscountSchema = z.object({
  enabled: z.boolean(),
  percent: z.number().min(0).max(50),
});

export const storeReturnsSchema = z.object({
  windowDays: z.int().min(0).max(60),
  autoRefundOnPickup: z.boolean(),
});

export const sessionPolicySchema = z.object({
  customerLifetimeDays: z.int().min(1).max(90),
  staffLifetimeHours: z.int().min(1).max(72),
  staffIdleMinutes: z.int().min(5).max(480),
  maxStaffSessions: z.int().min(1).max(10),
});

export const SETTINGS = {
  'store.general': {
    schema: storeGeneralSchema,
    default: { storeName: 'Wrrap Wear', supportEmail: '', supportPhone: '', gstin: '' },
  },
  'store.cod': {
    schema: storeCodSchema,
    default: { enabled: true, maxOrderPaise: 500000, extraFeePaise: 0 },
  },
  'store.prepaid_discount': {
    schema: prepaidDiscountSchema,
    default: { enabled: false, percent: 0 },
  },
  'store.returns': {
    schema: storeReturnsSchema,
    default: { windowDays: 7, autoRefundOnPickup: false },
  },
  'security.sessions': {
    schema: sessionPolicySchema,
    default: DEFAULT_SESSION_POLICY,
  },
  'security.staff_2fa_required': {
    schema: z.boolean(),
    default: false,
  },
} as const satisfies Record<string, { schema: z.ZodType; default: unknown }>;

export type SettingKey = keyof typeof SETTINGS;
export type SettingValue<K extends SettingKey> = z.infer<(typeof SETTINGS)[K]['schema']>;
export const SETTING_KEYS = Object.keys(SETTINGS) as SettingKey[];

/** Validated value, or the default when the stored value is missing or invalid. Never throws. */
export function parseSetting<K extends SettingKey>(key: K, raw: unknown): SettingValue<K> {
  const parsed = SETTINGS[key].schema.safeParse(raw);
  return (parsed.success ? parsed.data : SETTINGS[key].default) as SettingValue<K>;
}
