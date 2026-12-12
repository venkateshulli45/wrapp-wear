import { createAccessControl } from 'better-auth/plugins/access';
import { defaultStatements } from 'better-auth/plugins/admin/access';

/**
 * Better Auth's own access control for its admin endpoints (impersonation,
 * createUser and friends). App features are gated by lib/permissions.ts; this
 * only needs one Better Auth role per app role so roles validate.
 * Shared by the server (lib/auth.ts) and the browser client (lib/auth-client.ts).
 */
export const ac = createAccessControl(defaultStatements);

// Only what the app calls in-process: impersonation (Super Admin). Everything else in the
// admin plugin is disabled over HTTP (see DISABLED_AUTH_PATHS in lib/auth.ts).
const impersonator = ac.newRole({ user: ['impersonate'], session: [] });

const none = ac.newRole({ user: [], session: [] });

export const roles = {
  super_admin: impersonator,
  admin: none,
  order_manager: none,
  catalog_manager: none,
  support: none,
  customer: none,
};
