import { authorizeAction, ForbiddenError } from '@/lib/authz';
import { formatDateTime } from '@/lib/format';
import { toCsv } from '@/lib/orders/csv';
import { parseOrderFilters } from '@/lib/orders/filters';
import { exportOrders } from '@/lib/orders/queries';
import { STATUS_LABELS } from '@/lib/orders/state';

/** GET /admin/orders/export?…filters → CSV of the filtered orders (max 5,000). */
export async function GET(request: Request) {
  try {
    await authorizeAction('orders:view');
  } catch (error) {
    const message = error instanceof ForbiddenError ? error.message : 'Not allowed';
    return new Response(message, { status: 403 });
  }

  const params = Object.fromEntries(new URL(request.url).searchParams);
  const rows = await exportOrders(parseOrderFilters(params));
  const csv = toCsv([
    [
      'Order',
      'Placed',
      'Customer',
      'Mobile',
      'District',
      'Zone',
      'Items',
      'Total (₹)',
      'Payment',
      'Payment status',
      'Status',
      'AWB',
      'Last scan',
    ],
    ...rows.map((row) => [
      row.orderNumber,
      formatDateTime(row.placedAt),
      row.customerName,
      row.customerPhone.replace(/^\+/, ''),
      row.district,
      row.zone,
      row.itemsCount,
      row.totalPaise / 100,
      row.paymentMethod === 'cod' ? 'Cash on delivery' : 'Online',
      row.paymentStatus,
      STATUS_LABELS[row.status],
      row.awb,
      row.lastScanStatus,
    ]),
  ]);
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  return new Response(csv, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="orders-${date}.csv"`,
      'cache-control': 'no-store',
    },
  });
}
