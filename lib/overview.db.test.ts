import { describe, expect, it } from 'vitest';
import { createOrder, createUser, createVariant } from '@/test/fixtures';
import { listAuditEntries } from './audit-queries';
import { getOverviewStats } from './overview';

describe('overview stats (db)', () => {
  it('counts today’s orders, revenue and the work queues', async () => {
    const before = await getOverviewStats();
    const customer = await createUser();
    const { variant } = await createVariant();
    await createOrder({ userId: customer.id, variantId: variant.id, status: 'confirmed', quantity: 2 });
    await createOrder({ userId: customer.id, variantId: variant.id, status: 'in_transit' });
    await createOrder({ userId: customer.id, variantId: variant.id, status: 'cancelled' });
    await createOrder({ userId: customer.id, variantId: variant.id, status: 'delivered', paymentMethod: 'cod' });
    const after = await getOverviewStats();

    expect(after.ordersToday - before.ordersToday).toBe(4);
    // Cancelled orders don't count as revenue; 2 × ₹999 + ₹999 + ₹999.
    expect(after.revenueTodayPaise - before.revenueTodayPaise).toBe(399600);
    expect(after.toPack - before.toPack).toBe(1);
    expect(after.inTransit - before.inTransit).toBe(1);
    expect(after.codAwaiting.count - before.codAwaiting.count).toBe(1);
    expect(after.codAwaiting.paise - before.codAwaiting.paise).toBe(99900);
  });

  it('ignores orders placed before today in India', async () => {
    const before = await getOverviewStats();
    const customer = await createUser();
    const { variant } = await createVariant();
    await createOrder({
      userId: customer.id,
      variantId: variant.id,
      status: 'confirmed',
      placedAt: new Date(Date.now() - 2 * 86_400_000),
    });
    const after = await getOverviewStats();
    expect(after.ordersToday).toBe(before.ordersToday);
    expect(after.toPack - before.toPack).toBe(1);
  });
});

describe('audit log listing (db)', () => {
  it('filters by action prefix and actor', async () => {
    const { recordAudit } = await import('./audit');
    const { db } = await import('./db');
    const staff = await createUser({ role: 'admin', name: 'Audit Asha' });
    await recordAudit(db, { actor: { userId: staff.id }, action: 'user.banned', entityType: 'user', entityId: 'x' });
    await recordAudit(db, {
      actor: { userId: staff.id },
      action: 'order.status_changed',
      entityType: 'order',
      entityId: 'y',
    });

    const users = await listAuditEntries({ page: 1, actorId: staff.id, actionPrefix: 'user.' });
    expect(users.rows.map((row) => row.action)).toEqual(['user.banned']);
    expect(users.rows[0].actorName).toBe('Audit Asha');
    const all = await listAuditEntries({ page: 1, actorId: staff.id });
    expect(all.total).toBe(2);
  });
});
