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
  }
} satisfies Record<string, PermissionEntry>;

export type PermissionKey = keyof typeof PERMISSIONS;

/** Convenience: check if a role has a specific permission. */
export function can(role: Role, key: PermissionKey): boolean {
  return (PERMISSIONS[key].roles as Role[]).includes(role);
}
