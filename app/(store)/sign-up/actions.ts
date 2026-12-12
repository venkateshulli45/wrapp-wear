'use server';

import { headers } from 'next/headers';
import { toActionError } from '@/lib/actions';
import type { ActionResult } from '@/lib/action-result';
import { auth } from '@/lib/auth';
import { registerCustomerCore } from '@/lib/customers/register';

/** Creates the account and signs the shopper in on this device. */
export async function registerCustomer(input: {
  name: string;
  mobile: string;
  password: string;
  email?: string;
}): Promise<ActionResult> {
  try {
    const { phoneNumber } = await registerCustomerCore(input);
    await auth.api.signInPhoneNumber({ body: { phoneNumber, password: input.password }, headers: await headers() });
    return { ok: true, data: undefined };
  } catch (error) {
    return { ok: false, error: toActionError(error) };
  }
}
