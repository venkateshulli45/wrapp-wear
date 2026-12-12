import { canManageRole, isRole, isStaff, type Role } from '@/lib/permissions';

/**
 * Session ids a bulk "sign out all staff/customers" should remove: never the actor's
 * own current session, and only sessions of people whose role the actor can manage.
 */
export function selectSessionsForBulkRevoke(
  sessions: { id: string; userId: string; role: string }[],
  scope: 'staff' | 'customers',
  currentSessionId: string,
  actorRole: Role,
): string[] {
  return sessions
    .filter((session) => session.id !== currentSessionId)
    .filter((session) => (scope === 'staff' ? isStaff(session.role) : session.role === 'customer'))
    .filter((session) => isRole(session.role) && canManageRole(actorRole, session.role))
    .map((session) => session.id);
}
