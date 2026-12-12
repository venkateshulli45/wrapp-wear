import 'server-only';
import { type CustomerUser, authorizeCustomer } from '@/lib/customer-auth';
import { toActionError } from '@/lib/actions';
import type { ActionResult } from '@/lib/action-result';

/** Server-action wrapper for shoppers: needs a signed-in account, maps known errors to messages. */
export async function runCustomerAction<T>(fn: (customer: CustomerUser) => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn(await authorizeCustomer()) };
  } catch (error) {
    return { ok: false, error: toActionError(error) };
  }
}
