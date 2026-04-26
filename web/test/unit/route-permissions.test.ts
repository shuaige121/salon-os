// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { PERMISSIONS, can } from '@/lib/permissions';

/**
 * Wave X3 · route-level RBAC sanity checks.
 *
 * The PROTECTED_ROUTES table in `web/src/middleware.ts` keys off these
 * permission entries. If the role allowlists below regress, manager /
 * staff / yuangong would get a PII leak on /wa/**, or a boss would get
 * locked out of /admin. Pin them here so a future careless edit trips
 * this test instead of prod.
 *
 * The middleware itself cannot be easily unit-tested (it imports from
 * next/server which needs the next-dev runtime), but the two pure inputs
 * to its decision — the PERMISSIONS table and a role string comparison —
 * are trivial to assert here.
 */
describe('Wave X3 · route-level permissions', () => {
  it('wa.read admits boss / finance / manager only (no staff, no customer)', () => {
    expect(can('boss', 'wa.read')).toBe(true);
    expect(can('finance', 'wa.read')).toBe(true);
    expect(can('manager', 'wa.read')).toBe(true);
    expect(can('staff', 'wa.read')).toBe(false);
    expect(can('customer', 'wa.read')).toBe(false);
  });

  it('admin.access admits boss / finance only (manager / staff denied)', () => {
    expect(can('boss', 'admin.access')).toBe(true);
    expect(can('finance', 'admin.access')).toBe(true);
    expect(can('manager', 'admin.access')).toBe(false);
    expect(can('staff', 'admin.access')).toBe(false);
    expect(can('customer', 'admin.access')).toBe(false);
  });

  it('settings.view admits boss / finance / manager (staff denied)', () => {
    expect(can('boss', 'settings.view')).toBe(true);
    expect(can('finance', 'settings.view')).toBe(true);
    expect(can('manager', 'settings.view')).toBe(true);
    expect(can('staff', 'settings.view')).toBe(false);
    expect(can('customer', 'settings.view')).toBe(false);
  });

  it('PERMISSIONS entries for wa.read / admin.access are present and well-formed', () => {
    expect(PERMISSIONS['wa.read']).toBeDefined();
    expect(PERMISSIONS['wa.read'].roles.length).toBeGreaterThan(0);
    expect(PERMISSIONS['wa.read'].label).toMatch(/WhatsApp|会话/);

    expect(PERMISSIONS['admin.access']).toBeDefined();
    expect(PERMISSIONS['admin.access'].roles.length).toBeGreaterThan(0);
    expect(PERMISSIONS['admin.access'].label).toMatch(/后台|管理/);
  });
});
