'use server';

import { runAction } from '@/lib/actions';
import { rupeesToPaise } from '@/lib/money';
import { saveSettings } from '@/lib/settings/save';
import { GuardError } from '@/lib/users/guards';

export type StoreSettingsInput = {
  storeName: string;
  supportEmail: string;
  supportPhone: string;
  gstin: string;
  codEnabled: boolean;
  codMaxOrderRupees: string;
  codExtraFeeRupees: string;
  prepaidDiscountEnabled: boolean;
  prepaidDiscountPercent: string;
  returnWindowDays: string;
  autoRefundOnPickup: boolean;
};

function paise(value: string, label: string): number {
  const amount = rupeesToPaise(value);
  if (amount === null) throw new GuardError(`Enter ${label} as an amount in rupees, like 3000.`);
  return amount;
}

function whole(value: string, label: string): number {
  const number = Number(value);
  if (!Number.isInteger(number)) throw new GuardError(`Enter ${label} as a whole number.`);
  return number;
}

export async function saveStoreSettings(input: StoreSettingsInput) {
  return runAction('settings:store', ({ actor }) =>
    saveSettings(
      {
        'store.general': {
          storeName: input.storeName.trim(),
          supportEmail: input.supportEmail.trim(),
          supportPhone: input.supportPhone.trim(),
          gstin: input.gstin.trim().toUpperCase(),
        },
        'store.cod': {
          enabled: input.codEnabled,
          maxOrderPaise: paise(input.codMaxOrderRupees, 'the largest COD order'),
          extraFeePaise: paise(input.codExtraFeeRupees, 'the COD fee'),
        },
        'store.prepaid_discount': {
          enabled: input.prepaidDiscountEnabled,
          percent: Number(input.prepaidDiscountPercent || 0),
        },
        'store.returns': {
          windowDays: whole(input.returnWindowDays, 'the return window'),
          autoRefundOnPickup: input.autoRefundOnPickup,
        },
      },
      actor,
    ),
  );
}

export type SecuritySettingsInput = {
  customerLifetimeDays: string;
  staffLifetimeHours: string;
  staffIdleMinutes: string;
  maxStaffSessions: string;
  staff2faRequired: boolean;
};

export async function saveSecuritySettings(input: SecuritySettingsInput) {
  return runAction('settings:security', ({ staff, actor }) => {
    if (input.staff2faRequired && !staff.twoFactorEnabled) {
      throw new GuardError('Turn on two-step verification for your own account before requiring it for staff.');
    }
    return saveSettings(
      {
        'security.sessions': {
          customerLifetimeDays: whole(input.customerLifetimeDays, 'the customer sign-in length'),
          staffLifetimeHours: whole(input.staffLifetimeHours, 'the staff sign-in length'),
          staffIdleMinutes: whole(input.staffIdleMinutes, 'the idle time'),
          maxStaffSessions: whole(input.maxStaffSessions, 'the device limit'),
        },
        'security.staff_2fa_required': input.staff2faRequired,
      },
      actor,
    );
  });
}
