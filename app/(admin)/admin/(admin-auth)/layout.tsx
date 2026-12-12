import { AdminBrand } from '@/components/admin/brand';

export default function AdminAuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <aside className="hidden flex-col justify-between bg-sidebar p-10 text-sidebar-foreground lg:flex">
        <AdminBrand inverted />
        <p className="max-w-sm text-sm leading-relaxed">
          Orders, people and settings for the shop. Sign-ins here are for Wrrap Wear staff only.
        </p>
      </aside>
      <main className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <AdminBrand />
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
