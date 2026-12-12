import type { Metadata } from 'next';
import { TrackedOrderView } from '@/components/store/order-view';
import { trackOrder } from '@/lib/customers/orders';

export const metadata: Metadata = { title: 'Track your order' };

/** Works without signing in: order number plus the mobile number used to order. */
export default async function TrackPage({
  searchParams,
}: {
  searchParams: Promise<{ order?: string; mobile?: string }>;
}) {
  const { order: orderNumber = '', mobile = '' } = await searchParams;
  const searched = Boolean(orderNumber && mobile);
  const found = searched ? await trackOrder(orderNumber, mobile) : null;

  return (
    <main className="mx-auto max-w-3xl px-4 py-6">
      <h1 className="mb-1 font-semibold text-2xl">Track your order</h1>
      <p className="mb-5 text-muted-foreground text-sm">
        Enter your order number and the mobile number you ordered with.
      </p>
      <form className="mb-6 grid gap-3 rounded-xl border p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <label className="grid gap-1.5 text-sm">
          Order number
          <input
            name="order"
            defaultValue={orderNumber}
            placeholder="WW-2026-000123"
            required
            className="h-10 rounded-md border border-input px-3"
          />
        </label>
        <label className="grid gap-1.5 text-sm">
          Mobile number
          <input
            name="mobile"
            type="tel"
            defaultValue={mobile}
            placeholder="98480 12345"
            required
            className="h-10 rounded-md border border-input px-3"
          />
        </label>
        <button type="submit" className="h-10 rounded-md bg-primary px-5 font-medium text-primary-foreground">
          Track
        </button>
      </form>
      {searched && !found ? (
        <p role="alert" className="text-destructive text-sm">
          We couldn’t find an order with that number and mobile. Check both and try again.
        </p>
      ) : null}
      {found ? <TrackedOrderView order={found} /> : null}
    </main>
  );
}
