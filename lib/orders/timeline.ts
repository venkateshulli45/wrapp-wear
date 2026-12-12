import { formatINR } from '@/lib/format';
import type { OrderStatus } from './state';
import { STATUS_LABELS } from './state';

/** One line in an order's tracking timeline (status changes, courier scans, payments, refunds). */
export type TimelineEntry = {
  at: Date;
  kind: 'status' | 'scan' | 'payment' | 'refund';
  title: string;
  detail?: string;
  source: string;
  actorName?: string;
};

const METHOD_LABELS: Record<string, string> = { upi: 'UPI', card: 'card', netbanking: 'net banking', wallet: 'wallet' };
const REFUND_LABELS: Record<string, string> = {
  instant_upi: 'instant UPI refund',
  standard: 'refund to original payment method',
  cashgram: 'Cashgram payout link',
};
const REFUND_TITLES: Record<string, string> = {
  pending: 'Refund started',
  processing: 'Refund processing',
  succeeded: 'Refund sent',
  failed: 'Refund failed',
};
const PAYMENT_TITLES: Record<string, string> = {
  created: 'Payment started',
  pending: 'Payment pending',
  success: 'Payment received',
  failed: 'Payment failed',
  cancelled: 'Payment cancelled',
};

export function buildTimeline(input: {
  history: {
    createdAt: Date;
    fromStatus: OrderStatus | null;
    toStatus: OrderStatus;
    source: string;
    actorName: string | null;
    note: string | null;
  }[];
  shipmentEvents: { scannedAt: Date; status: string; statusCode: string; location: string | null }[];
  payments: { createdAt: Date; status: string; amountPaise: number; method: string | null }[];
  refunds: { initiatedAt: Date; status: string; amountPaise: number; mode: string }[];
}): TimelineEntry[] {
  const seenScans = new Set<string>();
  const entries: TimelineEntry[] = [
    ...input.history.map((row) => ({
      at: row.createdAt,
      kind: 'status' as const,
      title: STATUS_LABELS[row.toStatus],
      detail: row.note ?? undefined,
      source: row.source,
      actorName: row.actorName ?? undefined,
    })),
    ...input.shipmentEvents
      .filter((scan) => {
        const key = `${scan.status}|${scan.statusCode}|${scan.scannedAt.getTime()}`;
        if (seenScans.has(key)) return false;
        seenScans.add(key);
        return true;
      })
      .map((scan) => ({
        at: scan.scannedAt,
        kind: 'scan' as const,
        title: scan.status,
        detail: scan.location ?? undefined,
        source: 'delhivery',
      })),
    ...input.payments.map((row) => ({
      at: row.createdAt,
      kind: 'payment' as const,
      title: PAYMENT_TITLES[row.status] ?? row.status,
      detail: `${formatINR(row.amountPaise)}${row.method ? ` by ${METHOD_LABELS[row.method] ?? row.method}` : ''}`,
      source: 'cashfree',
    })),
    ...input.refunds.map((row) => ({
      at: row.initiatedAt,
      kind: 'refund' as const,
      title: REFUND_TITLES[row.status] ?? row.status,
      detail: `${formatINR(row.amountPaise)}, ${REFUND_LABELS[row.mode] ?? row.mode}`,
      source: 'cashfree',
    })),
  ];
  return entries.sort((a, b) => b.at.getTime() - a.at.getTime());
}
