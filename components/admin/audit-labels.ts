/** Plain-language names for audit actions, shared by the audit log and user activity. */
export const AUDIT_ACTION_LABELS: Record<string, string> = {
  'order.status_changed': 'Changed an order’s status',
  'order.note_added': 'Added an order note',
  'user.role_changed': 'Changed a role',
  'user.banned': 'Banned someone',
  'user.unbanned': 'Unbanned someone',
  'user.2fa_reset': 'Reset two-step verification',
  'user.impersonated': 'Viewed the store as a customer',
  'staff.invited': 'Invited a staff member',
  'staff.invite_revoked': 'Cancelled an invite',
  'staff.invite_accepted': 'Joined the team',
  'staff.removed': 'Removed someone from staff',
  'session.revoked': 'Signed out a device',
  'session.revoked_all_for_user': 'Signed someone out everywhere',
  'session.bulk_revoked': 'Signed out a group',
  'setting.updated': 'Changed a setting',
  'integration.updated': 'Changed an external app',
};
