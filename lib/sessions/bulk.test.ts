import { describe, expect, it } from 'vitest';
import { selectSessionsForBulkRevoke } from './bulk';

const sessions = [
  { id: 'current', userId: 'me', role: 'super_admin' },
  { id: 'sa2', userId: 'other-sa', role: 'super_admin' },
  { id: 'admin', userId: 'a', role: 'admin' },
  { id: 'support', userId: 's', role: 'support' },
  { id: 'cust1', userId: 'c1', role: 'customer' },
  { id: 'cust2', userId: 'c2', role: 'customer' },
];

describe('selectSessionsForBulkRevoke', () => {
  it('signs out all other staff for a super admin, keeping this device', () => {
    expect(selectSessionsForBulkRevoke(sessions, 'staff', 'current', 'super_admin')).toEqual([
      'sa2',
      'admin',
      'support',
    ]);
  });

  it('only signs out staff an admin can manage', () => {
    expect(selectSessionsForBulkRevoke(sessions, 'staff', 'admin', 'admin')).toEqual(['support']);
  });

  it('signs out only customers in the customers scope', () => {
    expect(selectSessionsForBulkRevoke(sessions, 'customers', 'current', 'super_admin')).toEqual(['cust1', 'cust2']);
  });

  it('gives roles without management rights nothing', () => {
    expect(selectSessionsForBulkRevoke(sessions, 'customers', 'support', 'support')).toEqual([]);
  });
});
