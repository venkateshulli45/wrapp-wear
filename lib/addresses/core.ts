import 'server-only';
import { and, asc, desc, eq, ne } from 'drizzle-orm';
import { db } from '@/lib/db';
import { address } from '@/lib/db/schema';
import { lookupPincode, UNSERVICEABLE_PIN_MESSAGE } from '@/lib/delivery/areas';
import { normalizeIndianMobile } from '@/lib/phone';
import { GuardError } from '@/lib/users/guards';

export type AddressInput = {
  fullName: string;
  phone: string;
  line1: string;
  line2?: string;
  landmark?: string;
  city: string;
  pincode: string;
  isDefault?: boolean;
};

export const NOT_YOURS_MESSAGE = 'That address isn’t yours.';

function parse(input: AddressInput) {
  const fullName = input.fullName.trim();
  if (!fullName) throw new GuardError('Enter the name of the person receiving the order.');
  const phone = normalizeIndianMobile(input.phone);
  if (!phone) throw new GuardError('Enter a 10-digit mobile number.');
  const line1 = input.line1.trim();
  if (!line1) throw new GuardError('Enter the house number and street.');
  const city = input.city.trim();
  if (!city) throw new GuardError('Enter the town or city.');
  const pincode = input.pincode.trim();
  if (!/^[1-9][0-9]{5}$/.test(pincode)) throw new GuardError('Enter a 6-digit PIN code.');
  const area = lookupPincode(pincode);
  if (!area) throw new GuardError(UNSERVICEABLE_PIN_MESSAGE);
  return {
    values: {
      fullName,
      phone,
      line1,
      line2: input.line2?.trim() || null,
      landmark: input.landmark?.trim() || null,
      city,
      district: area.district,
      state: 'Andhra Pradesh',
      pincode,
    },
    area,
  };
}

/** Delivery addresses: districts come from the PIN code; one address is the default. */
export async function saveAddressCore(
  userId: string,
  input: AddressInput & { id?: string },
): Promise<{ id: string; district: string; zone: 'A' | 'B' }> {
  const { values, area } = parse(input);
  return db.transaction(async (tx) => {
    const existing = await tx
      .select({ id: address.id, isDefault: address.isDefault })
      .from(address)
      .where(eq(address.userId, userId));
    let id = input.id;
    if (id) {
      if (!existing.some((row) => row.id === id)) throw new GuardError(NOT_YOURS_MESSAGE);
      await tx
        .update(address)
        .set({ ...values, updatedAt: new Date() })
        .where(eq(address.id, id));
    } else {
      [{ id }] = await tx
        .insert(address)
        .values({ ...values, userId })
        .returning({ id: address.id });
    }
    const makeDefault = input.isDefault || existing.length === 0 || (existing.length === 1 && existing[0].id === id);
    if (makeDefault) {
      await tx
        .update(address)
        .set({ isDefault: false })
        .where(and(eq(address.userId, userId), ne(address.id, id as string)));
      await tx
        .update(address)
        .set({ isDefault: true })
        .where(eq(address.id, id as string));
    }
    return { id: id as string, district: area.district, zone: area.zone };
  });
}

export async function deleteAddressCore(userId: string, id: string): Promise<void> {
  await db.transaction(async (tx) => {
    const [removed] = await tx
      .delete(address)
      .where(and(eq(address.id, id), eq(address.userId, userId)))
      .returning();
    if (!removed) throw new GuardError(NOT_YOURS_MESSAGE);
    if (removed.isDefault) {
      const [next] = await tx
        .select({ id: address.id })
        .from(address)
        .where(eq(address.userId, userId))
        .orderBy(desc(address.updatedAt))
        .limit(1);
      if (next) await tx.update(address).set({ isDefault: true }).where(eq(address.id, next.id));
    }
  });
}

/** Default first, then most recently used. */
export async function listAddresses(userId: string) {
  return db
    .select()
    .from(address)
    .where(eq(address.userId, userId))
    .orderBy(desc(address.isDefault), desc(address.updatedAt), asc(address.createdAt));
}

export type SavedAddress = Awaited<ReturnType<typeof listAddresses>>[number];
