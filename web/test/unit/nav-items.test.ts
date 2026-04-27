// @vitest-environment node
import { describe, it, expect } from 'vitest';
import {
  NAV_ITEMS,
  filterNavItemsByRole
} from '@/components/app/nav-items';

/**
 * P5-A3 · Role-aware navigation filter unit test.
 *
 * Ensures the `filterNavItemsByRole` helper (shared by Sidebar + MobileNav)
 * yields the exact visible set per role. Asserted counts match the contract:
 *   - boss    → all items (including Admin)
 *   - finance → no Cashier
 *   - manager → no Admin, no Complaints
 *   - staff   → Dashboard + Cashier + Members + Bills + Schemes (5)
 *   - null    → empty list (used during the initial session hydration window)
 */

describe('P5-A3 · filterNavItemsByRole', () => {
  it('boss sees every nav entry, including the Admin hub', () => {
    const visible = filterNavItemsByRole(NAV_ITEMS, 'boss');
    expect(visible.length).toBe(NAV_ITEMS.length);
    expect(visible.some((i) => i.key === 'admin')).toBe(true);
  });

  it('staff sees only the handful they can act on (no reports / admin / settings)', () => {
    const visible = filterNavItemsByRole(NAV_ITEMS, 'staff');
    const keys = visible.map((i) => i.key).sort();
    // Dashboard, Cashier, Members, Bills, Schemes — per contract persona review.
    expect(keys).toEqual(['bills', 'cashier', 'dashboard', 'members', 'schemes']);
    expect(keys).not.toContain('admin');
    expect(keys).not.toContain('reports');
    expect(keys).not.toContain('settings');
  });

  it('finance does NOT see Cashier (finance is office-only)', () => {
    const visible = filterNavItemsByRole(NAV_ITEMS, 'finance');
    const keys = visible.map((i) => i.key);
    expect(keys).not.toContain('cashier');
    expect(keys).toContain('admin');
    expect(keys).toContain('reports');
    expect(keys).toContain('complaints');
  });

  it('manager sees Cashier + Reports but NOT Admin / Complaints', () => {
    const visible = filterNavItemsByRole(NAV_ITEMS, 'manager');
    const keys = visible.map((i) => i.key);
    expect(keys).toContain('cashier');
    expect(keys).toContain('reports');
    expect(keys).toContain('staff');
    expect(keys).not.toContain('admin');
    expect(keys).not.toContain('complaints');
  });

  it('unknown / null role (hydration window) renders no entries', () => {
    expect(filterNavItemsByRole(NAV_ITEMS, null)).toEqual([]);
    expect(filterNavItemsByRole(NAV_ITEMS, undefined)).toEqual([]);
  });

  it('every item without a roles field is visible to every authenticated role', () => {
    const freeItems = NAV_ITEMS.filter((i) => !i.roles);
    const roles = ['boss', 'finance', 'manager', 'staff', 'customer'] as const;
    for (const r of roles) {
      const visible = filterNavItemsByRole(NAV_ITEMS, r);
      for (const f of freeItems) {
        expect(visible.some((v) => v.key === f.key)).toBe(true);
      }
    }
  });

  it('Admin entry exists and is gated to boss + finance only', () => {
    const admin = NAV_ITEMS.find((i) => i.key === 'admin');
    expect(admin).toBeDefined();
    expect(admin!.href).toBe('/admin/coupons');
    expect(admin!.roles).toEqual(['boss', 'finance']);
  });
});
