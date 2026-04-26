import type { ComponentType } from 'react';
import {
  BadgeDollarSign,
  BarChart3,
  Bell,
  Boxes,
  Home,
  MessageCircle,
  MessageSquareWarning,
  Receipt,
  Settings,
  Shield,
  Share2,
  ShoppingCart,
  Sparkles,
  Users,
  UsersRound
} from 'lucide-react';
import type { Role } from '@salon-os/shared';

/**
 * Primary navigation (desktop sidebar + mobile drawer). Order matches mrrj's
 * top nav plus the promoted Cashier entry — POS buried inside "单据 → 消费"
 * is lifted to tier-1 per MRRJ-REFERENCE.md §1.
 *
 * `key` matches a key in `messages.nav.*`, so A2-A5 consume labels via
 * `useTranslations('nav')`. Never hardcode Chinese / English strings here.
 *
 * P5-A3 · `roles` field — optional allowlist of roles that may see the entry
 * in the sidebar and the mobile drawer. Absent / undefined means "visible to
 * everyone logged in" (historical default — don't retrofit it on every item
 * unless there's a gate reason). Sidebar + MobileNav BOTH filter through the
 * same helper (`filterNavItemsByRole`) so the two surfaces never drift.
 *
 * Scoping rationale (confirmed per persona reviews in Wave 4):
 *   - `cashier`       — boss/manager/staff; finance is office-only and never
 *                       rings up customers.
 *   - `reports`       — boss/finance/manager only; staff have no reporting
 *                       need and revenue data is finance-grade.
 *   - `members`       — everyone touches members (staff look up phone-to-name
 *                       at checkout); no role filter.
 *   - `staff` (HR)    — boss/finance/manager (directory, contacts); staff
 *                       don't browse HR records.
 *   - `inventory`     — boss/finance/manager; staff consume but don't edit.
 *   - `bills`         — everyone; staff need to view their own receipts. The
 *                       bill-detail page applies row-level permission gates.
 *   - `schemes`       — everyone; staff need to see promo structure at POS.
 *   - `wa`            — boss/finance/manager; customer conversations are a
 *                       management tool.
 *   - `complaints`    — boss/finance; escalation tracker.
 *   - `notify`        — boss/finance/manager; broadcast sender, not consumer.
 *   - `share`         — boss/finance/manager; content plan + library.
 *   - `settings`      — boss/finance/manager; individual pages enforce
 *                       per-key gates inside the settings section.
 *   - `admin`         — boss/finance; central admin hub (coupons, gifts,
 *                       users, brands). Previously NOT in the sidebar at all —
 *                       boss persona review flagged this as "cannot find
 *                       admin without typing /admin manually".
 */
export interface NavItem {
  key: string;
  href: string;
  icon: ComponentType<{ className?: string }>;
  highlight?: boolean;
  /**
   * Optional role allowlist. `undefined` = visible to every authenticated
   * role. Consumers MUST treat `undefined` as an explicit "no filter" signal
   * (different from empty array, which would hide the entry for everyone).
   */
  roles?: Role[];
}

export const NAV_ITEMS: NavItem[] = [
  { key: 'dashboard', href: '/dashboard', icon: Home },
  {
    key: 'cashier',
    href: '/cashier',
    icon: ShoppingCart,
    highlight: true,
    roles: ['boss', 'manager', 'staff']
  },
  {
    key: 'reports',
    href: '/reports',
    icon: BarChart3,
    roles: ['boss', 'finance', 'manager']
  },
  { key: 'members', href: '/members', icon: Users },
  {
    key: 'staff',
    href: '/staff',
    icon: UsersRound,
    roles: ['boss', 'finance', 'manager']
  },
  {
    key: 'inventory',
    href: '/inventory',
    icon: Boxes,
    roles: ['boss', 'finance', 'manager']
  },
  { key: 'bills', href: '/bills', icon: Receipt },
  { key: 'schemes', href: '/schemes', icon: BadgeDollarSign },
  {
    key: 'wa',
    href: '/wa/history',
    icon: MessageCircle,
    roles: ['boss', 'finance', 'manager']
  },
  {
    key: 'complaints',
    href: '/complaints',
    icon: MessageSquareWarning,
    roles: ['boss', 'finance']
  },
  {
    key: 'notify',
    href: '/notify',
    icon: Bell,
    roles: ['boss', 'finance', 'manager']
  },
  {
    key: 'share',
    href: '/share',
    icon: Share2,
    roles: ['boss', 'finance', 'manager']
  },
  {
    key: 'settings',
    href: '/settings',
    icon: Settings,
    roles: ['boss', 'finance', 'manager']
  },
  {
    // P5-A3 — Admin entry. Covers the central admin hub (coupons, gifts,
    // users, brands) for boss/finance. Separate from /settings because the
    // UX model splits "configure how Salon OS works" (settings) from
    // "operate the privileged ops surface" (admin). Boss persona review:
    // "I don't see admin in the sidebar, I have to type /admin" — now fixed.
    key: 'admin',
    href: '/admin/coupons',
    icon: Shield,
    roles: ['boss', 'finance']
  }
];

/**
 * P5-A3 · Filter helper shared by Sidebar + MobileNav so the two surfaces
 * never diverge. Undefined / null role (not yet loaded / anonymous) returns
 * an empty list — the authed routes that consume this always have a session
 * by the time they render (middleware gate), so a null role means we're in
 * the brief hydration window and rendering nothing is safer than rendering
 * the full admin-inclusive list.
 *
 * Exported standalone for unit testing (kept separate from the component so
 * a vitest run can exercise it without booting React).
 */
export function filterNavItemsByRole(
  items: readonly NavItem[],
  role: Role | null | undefined
): NavItem[] {
  if (!role) return [];
  return items.filter((item) => !item.roles || item.roles.includes(role));
}

export { Sparkles };
