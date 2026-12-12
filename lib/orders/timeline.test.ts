import { describe, expect, it } from 'vitest';
import { buildTimeline } from './timeline';

const at = (hour: number) => new Date(`2026-12-10T${String(hour).padStart(2, '0')}:00:00Z`);

describe('buildTimeline', () => {
  it('merges status changes, scans and payments newest first, without duplicate scans', () => {
    const entries = buildTimeline({
      history: [
        {
          createdAt: at(1),
          fromStatus: 'pending_payment',
          toStatus: 'confirmed',
          source: 'cashfree',
          actorName: null,
          note: null,
        },
        {
          createdAt: at(3),
          fromStatus: 'confirmed',
          toStatus: 'packed',
          source: 'admin',
          actorName: 'Seed Order Manager',
          note: 'Poly mailer',
        },
      ],
      shipmentEvents: [
        { scannedAt: at(5), status: 'Picked up', statusCode: 'SHIPPED', location: 'Visakhapatnam Hub' },
        { scannedAt: at(6), status: 'In transit', statusCode: 'IN_TRANSIT', location: 'Kakinada Hub' },
        { scannedAt: at(6), status: 'In transit', statusCode: 'IN_TRANSIT', location: 'Kakinada Hub' },
      ],
      payments: [{ createdAt: at(0), status: 'success', amountPaise: 149900, method: 'upi' }],
      refunds: [],
    });

    expect(entries.map((entry) => [entry.kind, entry.title])).toEqual([
      ['scan', 'In transit'],
      ['scan', 'Picked up'],
      ['status', 'Packed'],
      ['status', 'Confirmed'],
      ['payment', 'Payment received'],
    ]);
    expect(entries[2]).toMatchObject({ actorName: 'Seed Order Manager', detail: 'Poly mailer', source: 'admin' });
    expect(entries[0]).toMatchObject({ detail: 'Kakinada Hub', source: 'delhivery' });
    expect(entries[4]).toMatchObject({ detail: '₹1,499 by UPI', source: 'cashfree' });
  });

  it('describes refunds and failed payments', () => {
    const entries = buildTimeline({
      history: [],
      shipmentEvents: [],
      payments: [{ createdAt: at(1), status: 'failed', amountPaise: 99900, method: 'card' }],
      refunds: [{ initiatedAt: at(2), status: 'succeeded', amountPaise: 99900, mode: 'instant_upi' }],
    });
    expect(entries.map((entry) => entry.title)).toEqual(['Refund sent', 'Payment failed']);
    expect(entries[0].detail).toBe('₹999, instant UPI refund');
  });
});
