import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { db } from '@/lib/db';
import { account, user } from '@/lib/db/schema';
import { registerCustomerCore } from './register';

const mobile = () => `9${String(Date.now()).slice(-6)}${String(Math.floor(Math.random() * 900) + 100)}`;

describe('registerCustomerCore (db)', () => {
  it('creates a customer with a normalised mobile and a password login', async () => {
    const number = mobile();
    const { phoneNumber } = await registerCustomerCore({
      name: ' Lakshmi ',
      mobile: `+91 ${number}`,
      password: 'sea-breeze-1',
    });

    expect(phoneNumber).toBe(`+91${number}`);
    const [row] = await db.select().from(user).where(eq(user.phoneNumber, phoneNumber));
    expect(row).toMatchObject({ name: 'Lakshmi', role: 'customer', email: `m${number}@customers.wrrapwear.local` });
    const [login] = await db.select().from(account).where(eq(account.userId, row.id));
    expect(login.providerId).toBe('credential');
    expect(login.password).not.toContain('sea-breeze-1');
  });

  it('keeps a real email when given', async () => {
    const number = mobile();
    await registerCustomerCore({
      name: 'Ravi',
      mobile: number,
      password: 'sea-breeze-1',
      email: `Ravi.${number}@Example.com`,
    });
    const [row] = await db
      .select()
      .from(user)
      .where(eq(user.phoneNumber, `+91${number}`));
    expect(row.email).toBe(`ravi.${number}@example.com`);
  });

  it('refuses a mobile that already has an account, however it is written', async () => {
    const number = mobile();
    await registerCustomerCore({ name: 'First', mobile: number, password: 'sea-breeze-1' });
    await expect(
      registerCustomerCore({ name: 'Second', mobile: `0${number}`, password: 'sea-breeze-1' }),
    ).rejects.toThrow('This mobile number already has an account. Sign in instead.');
  });

  it('explains bad input', async () => {
    await expect(registerCustomerCore({ name: 'X', mobile: '12345', password: 'sea-breeze-1' })).rejects.toThrow(
      'Enter a 10-digit mobile number.',
    );
    await expect(registerCustomerCore({ name: 'X', mobile: mobile(), password: 'short' })).rejects.toThrow(
      'Use at least 8 characters for your password.',
    );
    await expect(registerCustomerCore({ name: ' ', mobile: mobile(), password: 'sea-breeze-1' })).rejects.toThrow(
      'Enter your name.',
    );
    await expect(
      registerCustomerCore({ name: 'X', mobile: mobile(), password: 'sea-breeze-1', email: 'not-an-email' }),
    ).rejects.toThrow('Check the email address, or leave it empty.');
  });
});
