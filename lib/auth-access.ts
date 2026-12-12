import { createAccessControl } from 'better-auth/plugins/access';
import { defaultStatements } from 'better-auth/plugins/admin/access';

/**
 * Better Auth's own access control for its admin endpoints (impersonation,
 * createUser and friends). App features are gated by lib/permissions.ts; this
 * only needs one Better Auth role per app role so roles validate.
 * Shared by the server (lib/auth.ts) and the browser client (lib/auth-client.ts).
 */
export const ac = createAccessControl(defaultStatements);

const fullUserAdmin = ac.newRole({
  user: ['create', 'list', 'set-role', 'ban', 'impersonate', 'delete', 'set-password', 'set-email', 'get', 'update'],
  session: ['list', 'revoke', 'delete'],
});

const userAdminWithoutImpersonation = ac.newRole({
  user: ['create', 'list', 'set-role', 'ban', 'delete', 'set-password', 'set-email', 'get', 'update'],
  session: ['list', 'revoke', 'delete'],
});

const none = ac.newRole({ user: [], session: [] });

export const roles = {
  super_admin: fullUserAdmin,
  admin: userAdminWithoutImpersonation,
  order_manager: none,
  catalog_manager: none,
  support: none,
  customer: none,
};
