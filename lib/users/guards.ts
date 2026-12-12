import type { Role } from '@/lib/permissions';

/** A business rule refused the change. The message is safe to show to staff. */
export class GuardError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GuardError';
  }
}

export const LAST_SUPER_ADMIN_MESSAGE = 'There must always be at least one active Super Admin.';

/**
 * Refuses a change that would leave no active Super Admin.
 * `nextRole: null` means the user is being removed.
 */
export function assertNotLastSuperAdmin(input: {
  targetRole: Role;
  targetBanned: boolean;
  nextRole: Role | null;
  nextBanned: boolean;
  activeSuperAdminCount: number;
}): void {
  const isActiveSuperAdmin = input.targetRole === 'super_admin' && !input.targetBanned;
  if (!isActiveSuperAdmin) return;
  const staysActiveSuperAdmin = input.nextRole === 'super_admin' && !input.nextBanned;
  if (staysActiveSuperAdmin) return;
  if (input.activeSuperAdminCount <= 1) throw new GuardError(LAST_SUPER_ADMIN_MESSAGE);
}
