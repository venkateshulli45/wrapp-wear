import { AdminSidebar } from '@/components/admin/admin-sidebar';
import { AdminTopbar } from '@/components/admin/admin-topbar';
import { requireStaff } from '@/lib/authz';

export default async function AdminShellLayout({ children }: { children: React.ReactNode }) {
  const staff = await requireStaff();

  return (
    <div className="flex min-h-screen">
      <AdminSidebar role={staff.role} />
      <div className="flex min-w-0 flex-1 flex-col">
        <AdminTopbar name={staff.name} email={staff.email} role={staff.role} />
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
