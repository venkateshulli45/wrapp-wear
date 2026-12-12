import { Check } from 'lucide-react';
import { can, PERMISSION_LABELS, PERMISSIONS, ROLE_LABELS, STAFF_ROLES } from '@/lib/permissions';

/** Read-only view of what each staff role can do (roles are fixed in code). */
export function RolesMatrix() {
  return (
    <div className="overflow-x-auto rounded-lg border bg-card">
      <table className="w-full text-sm">
        <caption className="px-4 py-3 text-left text-muted-foreground text-sm">
          Roles are fixed so every permission is tested. To give someone different access, change their role on the
          Users page.
        </caption>
        <thead>
          <tr className="border-y bg-muted/60 text-left text-xs">
            <th scope="col" className="px-4 py-2 font-medium">
              What they can do
            </th>
            {STAFF_ROLES.map((role) => (
              <th key={role} scope="col" className="px-3 py-2 text-center font-medium">
                {ROLE_LABELS[role]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {PERMISSIONS.map((permission) => (
            <tr key={permission}>
              <th scope="row" className="px-4 py-2 text-left font-normal">
                {PERMISSION_LABELS[permission]}
              </th>
              {STAFF_ROLES.map((role) => (
                <td key={role} className="px-3 py-2 text-center">
                  {can(role, permission) ? (
                    <Check className="mx-auto size-4 text-primary" aria-label="Yes" />
                  ) : (
                    <span className="sr-only">No</span>
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
