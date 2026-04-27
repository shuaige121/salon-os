/**
 * Salon OS · RBAC Permissions
 *
 * Canonical 22-key permission table per C8-auth-login.md §2026-04-24 scope extension.
 * Every settings page (and other guarded pages) reads PERMISSIONS to decide
 * whether to show the page or render a 403 friendly screen.
 *
 * Roles in escalation order: boss > finance > manager > staff > customer
 * "roles" array = roles that ARE allowed (exact match, no hierarchy expansion —
 * caller checks `permissions[key].roles.includes(session.role)`).
 */

import type { Role } from '@salon-os/shared';

export interface PermissionEntry {
  /** Human-readable description (zh-CN) */
  label: string;
  /** Allowed roles */
  roles: Role[];
}

export const PERMISSIONS = {
  // ── Settings · Base ──────────────────────────────────────────────────────
  'settings.stores': {
    label: '门店管理',
    roles: ['boss', 'finance', 'manager'] as Role[]
  },
  'settings.entities': {
    label: '法人管理',
    roles: ['boss', 'finance'] as Role[]
  },
  'settings.users': {
    label: '用户管理',
    roles: ['boss', 'finance'] as Role[]
  },
  'settings.brands': {
    label: '品牌管理（FB/WA 账号）',
    roles: ['boss'] as Role[]
  },
  'settings.departments': {
    label: '部门 / 职位',
    roles: ['boss', 'finance', 'manager'] as Role[]
  },

  // ── Settings · Params ────────────────────────────────────────────────────
  'settings.services': {
    label: '服务项目',
    roles: ['boss', 'finance', 'manager'] as Role[]
  },
  'settings.card_types': {
    label: '会员卡类型',
    roles: ['boss', 'finance'] as Role[]
  },
  'settings.payment_methods': {
    label: '支付方式',
    roles: ['boss', 'finance'] as Role[]
  },
  'settings.opening_hours': {
    label: '营业时间',
    roles: ['boss', 'finance', 'manager'] as Role[]
  },
  'settings.price_strategy': {
    label: '价格策略',
    roles: ['boss', 'finance'] as Role[]
  },
  'settings.discount_tiers': {
    label: '折扣阶梯',
    roles: ['boss'] as Role[]
  },

  // ── Settings · Compliance ────────────────────────────────────────────────
  'settings.gst': {
    label: 'GST 设置（时间线）',
    roles: ['boss', 'finance'] as Role[]
  },
  'settings.cpf': {
    label: 'CPF 配置',
    roles: ['boss', 'finance'] as Role[]
  },
  'settings.payroll': {
    label: '薪资周期',
    roles: ['boss', 'finance'] as Role[]
  },
  'settings.staff_costs': {
    label: '员工成本配置',
    roles: ['boss', 'finance'] as Role[]
  },
  'settings.thresholds': {
    label: '财务阈值（大单 / 自动签）',
    roles: ['boss', 'finance'] as Role[]
  },
  'settings.cost_guard': {
    label: '成本护栏（只读）',
    roles: ['boss', 'finance'] as Role[]
  },

  // ── POS / Transactions ───────────────────────────────────────────────────
  'pos.dual_sign_override': {
    label: '越权双签（强制通过）',
    roles: ['boss'] as Role[]
  },
  'pos.void_transaction': {
    label: '作废交易',
    roles: ['boss', 'finance', 'manager'] as Role[]
  },
  // P5-B1 · Refund E2E · mirror of api/src/lib/permissions.ts "pos.refund".
  // Roles identical (boss / finance / manager). Controls whether the
  // `/bills/:sn` detail page shows the Refund button. API enforces the
  // same key on the server edge via requirePermission('pos.refund').
  'pos.refund': {
    label: '退款开单',
    roles: ['boss', 'finance', 'manager'] as Role[]
  },

  // ── Staff / Payroll ──────────────────────────────────────────────────────
  'staff.view_nric': {
    label: '查看 NRIC / FIN',
    roles: ['finance'] as Role[]
  },
  'staff.view_salary': {
    label: '查看员工薪资',
    roles: ['boss', 'finance', 'manager'] as Role[]
  },
  'payroll.sign': {
    label: '签核薪资单',
    roles: ['boss', 'finance'] as Role[]
  },

  // ── Member data visibility (was hard-coded in lib/format.ts pre-C8-C) ───
  'member.view_full_mobile': {
    // Unmasked mobile for members list / detail. Staff see `****1234`.
    label: '查看完整手机号',
    roles: ['boss', 'finance', 'manager'] as Role[]
  },
  'member.view_consumption_history': {
    // Historical orders timeline on member detail.
    label: '查看消费历史',
    roles: ['boss', 'finance', 'manager'] as Role[]
  },
  'member.view_ltv': {
    // LTV / cross-store aggregate metrics — finance-grade data.
    label: '查看 LTV / 跨店数据',
    roles: ['boss', 'finance'] as Role[]
  },

  // ── WA conversations (was hard-coded in components/wa/message-thread) ──
  'wa.reply_always': {
    // Manager/finance/boss may reply regardless of conversation status.
    // Staff can reply only when the conversation is `open`.
    label: 'WA 消息无限制回复',
    roles: ['boss', 'finance', 'manager'] as Role[]
  },

  // ── Gift & coupon admin (C13, replaces fixtures/admin/permissions-mock) ─
  'coupon.create': {
    label: '创建 / 发放 / 作废优惠券',
    roles: ['boss', 'finance'] as Role[]
  },
  'gift.create': {
    label: '创建 / 发放 / 作废赠品',
    roles: ['boss', 'finance'] as Role[]
  },

  // ── P5-B3 · D1-backed template CRUD (mirrors API coupon:read/write + gift:read/write)
  //
  // Keys introduced when the admin pages moved from MOCK_COUPON_TEMPLATES /
  // MOCK_GIFT_TEMPLATES local state onto real POST/PATCH/DELETE against
  // /api/coupons + /api/gifts. `.read` allows manager (parity with API
  // `coupon:read` + `gift:read` so the list page loads for them on mobile).
  // `.write` stays finance-grade to match the API enforcement.
  'coupon.read': {
    label: '优惠券模板查询',
    roles: ['boss', 'finance', 'manager'] as Role[]
  },
  'coupon.write': {
    label: '优惠券模板创建 / 编辑 / 归档',
    roles: ['boss', 'finance'] as Role[]
  },
  'gift.read': {
    label: '礼品模板查询',
    roles: ['boss', 'finance', 'manager'] as Role[]
  },
  'gift.write': {
    label: '礼品模板创建 / 编辑 / 归档',
    roles: ['boss', 'finance'] as Role[]
  },

  // ── Polish-5 · Page-level read gates (2026-04-24) ─────────────────────────
  //
  // Prior to this, frontend pages either rendered the full shell and let the
  // backend 403 surface as an error card, or (in the /admin case) showed a
  // full-page deny via `AccessDenied`. These keys extend the same pattern to
  // reports / settings-list / staff-list / cashier so every guarded route
  // consistently redirects into the "权限不足" deny UI via <PermissionGuard>.
  //
  // Scoping rationale (mirrors the walkthrough personas):
  //   · reports.read   — boss / finance / manager can view reports. Staff
  //                      (yuangong) and customer cannot.
  //   · employees.read — boss / finance / manager can view the staff list.
  //                      Staff themselves can only open their own profile
  //                      (served by /staff/[id] under different scope), not
  //                      the tenant-wide list.
  //   · pos.access     — cashier POS is for boss / manager / staff.
  //                      Finance (caiwu) and customer do NOT operate POS.
  //                      This fixes the walkthrough finding that caiwu could
  //                      reach /cashier via direct URL even though the
  //                      sidebar hides it.
  //   · settings.view  — any role that owns at least one settings.* sub-page
  //                      is allowed into the /settings shell. The individual
  //                      sub-pages still check their own specific key.
  'reports.read': {
    label: '报表查看',
    roles: ['boss', 'finance', 'manager'] as Role[]
  },
  'employees.read': {
    label: '员工列表查看',
    roles: ['boss', 'finance', 'manager'] as Role[]
  },
  'pos.access': {
    label: '收银 POS 操作',
    roles: ['boss', 'manager', 'staff'] as Role[]
  },
  'settings.view': {
    label: '设置入口访问',
    roles: ['boss', 'finance', 'manager'] as Role[]
  },
  // ── Wave X3 · PII / admin route-level guards (2026-04-24) ─────────────────
  //
  // These keys back the middleware-level redirect-to-403 check in
  // `web/src/middleware.ts` so a direct URL like `/zh-CN/wa/history` or
  // `/zh-CN/admin/users` is denied at the edge before the page renders.
  //
  // Prior to Wave X3 walker (jingli/yuangong persona QA) found that a staff
  // user who type `/wa/history` into the URL bar after login could read the
  // full WhatsApp conversation log (phone numbers + message bodies). Staff
  // were force-redirected away from `/dashboard` but other shell routes had
  // no route-level guard. This closes that PII channel.
  //
  //   · wa.read         — WA conversations + broadcast + template admin.
  //                       Boss / finance / manager only. Staff cannot see
  //                       customer PII from the URL bar.
  //   · admin.access    — `/admin/**` umbrella (gift / coupon / user admin).
  //                       Boss + finance only. Manager never, staff never.
  //                       The individual admin sub-pages still check their
  //                       own more-specific keys (coupon.write, gift.write,
  //                       users:admin on the API).
  'wa.read': {
    label: 'WhatsApp 会话查看',
    roles: ['boss', 'finance', 'manager'] as Role[]
  },
  'admin.access': {
    label: '后台管理入口',
    roles: ['boss', 'finance'] as Role[]
  }
} satisfies Record<string, PermissionEntry>;

export type PermissionKey = keyof typeof PERMISSIONS;

/** Convenience: check if a role has a specific permission. */
export function can(role: Role, key: PermissionKey): boolean {
  return (PERMISSIONS[key].roles as Role[]).includes(role);
}

/**
 * Return true if the given role holds ANY of the listed permissions. Mirrors
 * the API previously exported from `fixtures/admin/permissions-mock.ts`
 * (kept signature-compatible so migrating sites is a 1-line import swap).
 *
 * Usage:
 *   requireAnyOf(['coupon.create', 'gift.create'], session.role)
 */
export function requireAnyOf(keys: PermissionKey[], role: Role): boolean {
  return keys.some((k) => can(role, k));
}
