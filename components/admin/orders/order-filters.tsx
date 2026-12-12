import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { OrderFilters } from '@/lib/orders/filters';

const selectClass =
  'h-9 w-full rounded-md border border-input bg-card px-2 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

const PAYMENT_STATUSES: [string, string][] = [
  ['pending', 'Awaiting payment'],
  ['paid', 'Paid online'],
  ['failed', 'Payment failed'],
  ['cod_pending', 'COD to collect'],
  ['cod_collected', 'COD collected'],
  ['refunded', 'Refunded'],
  ['partially_refunded', 'Partly refunded'],
];

const ymd = (date?: Date) => (date ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(date) : '');

/** Plain GET form so every filter lives in the URL (shareable, back-button friendly). */
export function OrderFiltersForm({ filters, districts }: { filters: OrderFilters; districts: string[] }) {
  return (
    <form
      className="grid gap-3 rounded-lg border bg-card p-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_repeat(5,minmax(0,1fr))_auto]"
      role="search"
    >
      <input type="hidden" name="group" value={filters.group} />
      <div className="grid gap-1.5">
        <Label htmlFor="q" className="text-xs">
          Search
        </Label>
        <Input
          id="q"
          name="q"
          type="search"
          defaultValue={filters.q}
          placeholder="Order number, mobile or AWB"
          className="h-9"
        />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="from" className="text-xs">
          Placed from
        </Label>
        <Input id="from" name="from" type="date" defaultValue={ymd(filters.from)} className="h-9" />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="to" className="text-xs">
          Placed to
        </Label>
        <Input id="to" name="to" type="date" defaultValue={ymd(filters.to)} className="h-9" />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="paymentMethod" className="text-xs">
          Payment
        </Label>
        <select
          id="paymentMethod"
          name="paymentMethod"
          defaultValue={filters.paymentMethod ?? ''}
          className={selectClass}
        >
          <option value="">Any</option>
          <option value="prepaid">Online</option>
          <option value="cod">Cash on delivery</option>
        </select>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="paymentStatus" className="text-xs">
          Payment status
        </Label>
        <select
          id="paymentStatus"
          name="paymentStatus"
          defaultValue={filters.paymentStatus ?? ''}
          className={selectClass}
        >
          <option value="">Any</option>
          {PAYMENT_STATUSES.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="district" className="text-xs">
          District
        </Label>
        <select id="district" name="district" defaultValue={filters.district ?? ''} className={selectClass}>
          <option value="">Any</option>
          {districts.map((district) => (
            <option key={district} value={district}>
              {district}
            </option>
          ))}
        </select>
      </div>
      <div className="flex items-end gap-2">
        <Button type="submit" variant="outline" className="h-9">
          Apply
        </Button>
        <Button asChild variant="ghost" className="h-9">
          <Link href={`/admin/orders?group=${filters.group}`}>Reset</Link>
        </Button>
      </div>
    </form>
  );
}
