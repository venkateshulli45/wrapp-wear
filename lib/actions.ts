import 'server-only';
import { ZodError } from 'zod';
import type { AuditActor } from '@/lib/audit';
import { authorizeAction, ForbiddenError, type StaffUser } from '@/lib/authz';
import { OrderTransitionError } from '@/lib/orders/transition';
import type { Permission } from '@/lib/permissions';
import { GuardError } from '@/lib/users/guards';
import type { ActionResult } from './action-result';

export type { ActionResult } from './action-result';

/** Errors whose messages are written for staff and safe to show as-is. */
export function toActionError(error: unknown): string {
  if (error instanceof ForbiddenError || error instanceof GuardError || error instanceof OrderTransitionError) {
    return error.message;
  }
  if (error instanceof ZodError) return error.issues[0]?.message ?? 'Some values are invalid.';
  console.error(error);
  return 'Something went wrong. Please try again.';
}

/**
 * Standard server-action wrapper: authorize, run, and map known errors to
 * `{ ok: false, error }` so the UI can toast them.
 */
export async function runAction<T>(
  permission: Permission | undefined,
  fn: (ctx: { staff: StaffUser; actor: AuditActor }) => Promise<T>,
): Promise<ActionResult<T>> {
  try {
    const ctx = await authorizeAction(permission);
    return { ok: true, data: await fn(ctx) };
  } catch (error) {
    return { ok: false, error: toActionError(error) };
  }
}
