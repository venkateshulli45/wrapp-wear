import { describe, expect, it } from 'vitest';
import { DEFAULT_SESSION_POLICY } from '@/lib/sessions/policy';
import { parseSetting, SETTINGS } from './schemas';

describe('parseSetting', () => {
  it('falls back to the default for invalid values', () => {
    expect(parseSetting('security.sessions', { staffLifetimeHours: 'x' })).toEqual(DEFAULT_SESSION_POLICY);
  });

  it('falls back to the default for missing values', () => {
    expect(parseSetting('store.cod', undefined)).toEqual(SETTINGS['store.cod'].default);
    expect(parseSetting('security.staff_2fa_required', null)).toBe(false);
  });

  it('keeps valid values', () => {
    const cod = { enabled: false, maxOrderPaise: 300000, extraFeePaise: 0 };
    expect(parseSetting('store.cod', cod)).toEqual(cod);
  });

  it('has the spec defaults', () => {
    expect(SETTINGS['store.cod'].default).toEqual({ enabled: true, maxOrderPaise: 500000, extraFeePaise: 0 });
    expect(SETTINGS['store.prepaid_discount'].default).toEqual({ enabled: false, percent: 0 });
    expect(SETTINGS['store.returns'].default).toEqual({ windowDays: 7, autoRefundOnPickup: false });
    expect(SETTINGS['security.sessions'].default).toEqual({
      customerLifetimeDays: 30,
      staffLifetimeHours: 12,
      staffIdleMinutes: 60,
      maxStaffSessions: 3,
    });
    expect(SETTINGS['store.general'].default).toEqual({
      storeName: 'Wrrap Wear',
      supportEmail: '',
      supportPhone: '',
      gstin: '',
    });
  });
});
