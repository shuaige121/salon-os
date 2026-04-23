/**
 * C13 · Gift & Coupon Admin — Permission mock.
 *
 * C6 agent provides the authority `lib/permissions.ts` — after merge switch
 * every import here to the real module.
 *
 * Permissions relevant to C13:
 *   coupon.create  — create / issue / revoke coupons
 *   gift.create    — create / issue / revoke gifts
 *
 * RBAC ladder (MASTER-PLAN §4):
 *   boss     → all
 *   finance  → all
 *   manager  → none (403 friendly page)
 *   staff    → none (403 friendly page)
 */

import type { Role } from '@salon-os/shared';

/** Permissions relevant to C13. Extend as C6 lands. */
export type Permission = 'coupon.create' | 'gift.create';

const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  boss: ['coupon.create', 'gift.create'],
  finance: ['coupon.create', 'gift.create'],
  manager: [],
  staff: [],
  customer: []
};

/**
 * Returns true if the given role holds at least one of the required
 * permissions. Mirrors the guard used in page components.
 *
 * Usage:
 *   requireAnyOf(['coupon.create', 'gift.create'], session.role)
 */
export function requireAnyOf(required: Permission[], role: Role): boolean {
  const held = ROLE_PERMISSIONS[role] ?? [];
  return required.some((p) => held.includes(p));
}
