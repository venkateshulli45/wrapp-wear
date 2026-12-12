import { z } from 'zod';
import { DEFAULT_SESSION_POLICY } from '@/lib/sessions/policy';

/**
 * Every admin-editable setting: its key, zod schema and default (spec §2 app_setting).
 * Money is in paise. Pure module so forms can reuse the schemas.
 */

const rupeesCap = 10_00_000_00; // ₹10 lakh in paise

export const storeGeneralSchema = z.object({
  storeName: z.string().trim().min(1, 'Enter the store name.').max(80, 'Keep the store name under 80 characters.'),
  supportEmail: z.union([z.literal(''), z.email('Enter a valid support email.')]),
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
  maxOrderPaise: z
    .int()
    .min(0, 'The COD limit can’t be negative.')
    .max(rupeesCap, 'The COD limit can be at most ₹10,00,000.'),
  extraFeePaise: z.int().min(0, 'The COD fee can’t be negative.').max(100_000, 'The COD fee can be at most ₹1,000.'),
});

export const prepaidDiscountSchema = z.object({
  enabled: z.boolean(),
  percent: z
    .number()
    .min(0, 'The online payment discount must be 0 to 50%.')
    .max(50, 'The online payment discount must be 0 to 50%.'),
});

export const storeReturnsSchema = z.object({
  windowDays: z
    .int()
    .min(0, 'The return window must be 0 to 60 days.')
    .max(60, 'The return window must be 0 to 60 days.'),
  autoRefundOnPickup: z.boolean(),
});

const CUSTOMER_DAYS = 'Customers can stay signed in for 1 to 90 days.';
const STAFF_HOURS = 'Staff sign-ins can last 1 to 72 hours.';
const IDLE_MINUTES = 'The idle time must be between 5 and 480 minutes.';
const MAX_SESSIONS = 'Allow between 1 and 10 devices per staff member.';

export const sessionPolicySchema = z.object({
  customerLifetimeDays: z.int().min(1, CUSTOMER_DAYS).max(90, CUSTOMER_DAYS),
  staffLifetimeHours: z.int().min(1, STAFF_HOURS).max(72, STAFF_HOURS),
  staffIdleMinutes: z.int().min(5, IDLE_MINUTES).max(480, IDLE_MINUTES),
  maxStaffSessions: z.int().min(1, MAX_SESSIONS).max(10, MAX_SESSIONS),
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
