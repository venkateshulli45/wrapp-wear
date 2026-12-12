import { describe, expect, it } from 'vitest';
import { createUser } from '@/test/fixtures';
import { type AddressInput, deleteAddressCore, listAddresses, saveAddressCore } from './core';

const home = (overrides: Partial<AddressInput> = {}): AddressInput => ({
  fullName: 'Lakshmi Prasanna',
  phone: '98480 12345',
  line1: '12-3-45, Beach Road',
  line2: 'Near RK Beach',
  landmark: '',
  city: 'Visakhapatnam',
  pincode: '530017',
  ...overrides,
});

describe('addresses (db)', () => {
  it('works out the district and zone from the PIN code, and makes the first address default', async () => {
    const shopper = await createUser();
    const saved = await saveAddressCore(shopper.id, home());
    expect(saved).toMatchObject({ district: 'Visakhapatnam', zone: 'A' });
    const [row] = await listAddresses(shopper.id);
    expect(row).toMatchObject({ phone: '+919848012345', isDefault: true, state: 'Andhra Pradesh', landmark: null });
  });

  it('keeps exactly one default', async () => {
    const shopper = await createUser();
    const first = await saveAddressCore(shopper.id, home());
    const second = await saveAddressCore(shopper.id, home({ pincode: '533001', city: 'Kakinada', isDefault: true }));
    const rows = await listAddresses(shopper.id);
    expect(rows.find((row) => row.id === second.id)).toMatchObject({ isDefault: true, district: 'East Godavari' });
    expect(rows.find((row) => row.id === first.id)?.isDefault).toBe(false);
    expect(rows[0].id).toBe(second.id);
  });

  it('refuses PIN codes outside the delivery area and bad phone numbers', async () => {
    const shopper = await createUser();
    await expect(saveAddressCore(shopper.id, home({ pincode: '500001' }))).rejects.toThrow(
      'We don’t deliver to this PIN code yet.',
    );
    await expect(saveAddressCore(shopper.id, home({ phone: '12345' }))).rejects.toThrow(
      'Enter a 10-digit mobile number.',
    );
    await expect(saveAddressCore(shopper.id, home({ line1: ' ' }))).rejects.toThrow(
      'Enter the house number and street.',
    );
  });

  it('won’t touch someone else’s address', async () => {
    const owner = await createUser();
    const other = await createUser();
    const { id } = await saveAddressCore(owner.id, home());
    await expect(saveAddressCore(other.id, { ...home({ city: 'Hacked' }), id })).rejects.toThrow(
      'That address isn’t yours.',
    );
    await expect(deleteAddressCore(other.id, id)).rejects.toThrow('That address isn’t yours.');
    expect((await listAddresses(owner.id))[0].city).toBe('Visakhapatnam');
  });

  it('moves the default when the default address is deleted', async () => {
    const shopper = await createUser();
    const first = await saveAddressCore(shopper.id, home());
    await saveAddressCore(shopper.id, home({ city: 'Gajuwaka', pincode: '530026' }));
    await deleteAddressCore(shopper.id, first.id);
    const rows = await listAddresses(shopper.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ city: 'Gajuwaka', isDefault: true });
  });
});
