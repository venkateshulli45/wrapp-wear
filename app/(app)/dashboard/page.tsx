import { redirect } from 'next/navigation';
import { isStaff } from '@/lib/permissions';
import { requireUser } from '@/lib/session';

/** Old starter page: staff go to the admin, shoppers to their account. */
export default async function DashboardPage() {
  const user = await requireUser();
  redirect(isStaff(user.role) ? '/admin' : '/account');
}
