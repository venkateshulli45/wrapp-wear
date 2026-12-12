import { describe, expect, it } from 'vitest';
import { ADMIN_NAV, navFor } from './nav';

const hrefs = (role: Parameters<typeof navFor>[0]) => navFor(role).map((item) => item.href);

describe('navFor', () => {
  it('shows a catalog manager the overview and products', () => {
    expect(hrefs('catalog_manager')).toEqual(['/admin', '/admin/products']);
  });

  it('shows support orders and users but not settings', () => {
    expect(hrefs('support')).toEqual(['/admin', '/admin/orders', '/admin/users']);
  });

  it('shows an order manager orders and users', () => {
    expect(hrefs('order_manager')).toEqual(['/admin', '/admin/orders', '/admin/users']);
  });

  it('shows a super admin everything', () => {
    expect(hrefs('super_admin')).toEqual(ADMIN_NAV.map((item) => item.href));
    expect(ADMIN_NAV).toHaveLength(7);
  });

  it('shows customers nothing', () => {
    expect(hrefs('customer')).toEqual([]);
  });
});
