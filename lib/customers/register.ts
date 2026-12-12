import 'server-only';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/lib/db';
import { user } from '@/lib/db/schema';
import { normalizeIndianMobile } from '@/lib/phone';
import { createCredentialUser } from '@/lib/users/credentials';
import { GuardError } from '@/lib/users/guards';

export const MIN_CUSTOMER_PASSWORD_LENGTH = 8;

/** Customer sign-up with a mobile number + password (no SMS yet). Email is optional. */
export async function registerCustomerCore(input: {
  name: string;
  mobile: string;
  password: string;
  email?: string;
}): Promise<{ phoneNumber: string }> {
  const name = input.name.trim();
  if (!name) throw new GuardError('Enter your name.');
  const phoneNumber = normalizeIndianMobile(input.mobile);
  if (!phoneNumber) throw new GuardError('Enter a 10-digit mobile number.');
  if (input.password.length < MIN_CUSTOMER_PASSWORD_LENGTH) {
    throw new GuardError(`Use at least ${MIN_CUSTOMER_PASSWORD_LENGTH} characters for your password.`);
  }
  const rawEmail = input.email?.trim();
  if (rawEmail && !z.email().safeParse(rawEmail).success)
    throw new GuardError('Check the email address, or leave it empty.');
  // Better Auth needs an email on every account; customers without one get an internal placeholder.
  const email = rawEmail ? rawEmail.toLowerCase() : `m${phoneNumber.slice(3)}@customers.wrrapwear.local`;

  await db.transaction(async (tx) => {
    const [taken] = await tx.select({ id: user.id }).from(user).where(eq(user.phoneNumber, phoneNumber));
    if (taken) throw new GuardError('This mobile number already has an account. Sign in instead.');
    try {
      await createCredentialUser(tx, { email, name, password: input.password, role: 'customer', phoneNumber });
    } catch (error) {
      if (error instanceof GuardError && rawEmail)
        throw new GuardError('This email already has an account. Sign in instead.');
      throw error;
    }
  });
  return { phoneNumber };
}
