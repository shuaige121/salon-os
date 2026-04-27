/**
 * Cashier fixture: txn_discount_approvals mock
 *
 * Mirrors S1-schema-v1-2.md §txn_discount_approvals. Each row represents a
 * pending / resolved discount approval request raised by cashier staff.
 *
 * approval_mode: 'pct' = percentage off gross · 'cents' = fixed deduction
 * status: 'pending' | 'approved' | 'rejected'
 * routed_to: the role required based on pct thresholds in sys_settings
 */

export type DiscountMode = 'pct' | 'cents';
export type ApprovalStatus = 'pending' | 'approved' | 'rejected';
export type ApprovalRole = 'manager' | 'finance' | 'boss';

export interface DiscountApproval {
  id: string;
  /** Order SN the discount applies to (or pending order if not yet confirmed) */
  order_sn: string;
  /** ID of the staff who raised the request */
  requester_staff_id: string;
  requester_name: string;
  /** gross total before discount (cents) */
  gross_cents: number;
  /** discount mode */
  mode: DiscountMode;
  /** pct mode: 0–100 float; cents mode: integer cents */
  value: number;
  /** derived discount amount in cents (computed for display) */
  discount_cents: number;
  /** business reason provided by cashier */
  reason: string;
  /** which role must approve */
  routed_to: ApprovalRole;
  status: ApprovalStatus;
  /** if resolved, who acted and when */
  resolved_by_name?: string;
  resolved_at?: string;
  rejection_note?: string;
  requested_at: string;
}

export const MOCK_DISCOUNT_APPROVALS: DiscountApproval[] = [
  {
    id: 'da_001',
    order_sn: 'Z2026042200001',
    requester_staff_id: 'em_002',
    requester_name: 'Annie',
    gross_cents: 28_800,
    mode: 'pct',
    value: 15,
    discount_cents: 4_320,
    reason: '会员生日月优惠',
    routed_to: 'manager',
    status: 'approved',
    resolved_by_name: 'Jenny',
    resolved_at: '2026-04-22T10:05:00+08:00',
    requested_at: '2026-04-22T10:02:00+08:00'
  },
  {
    id: 'da_002',
    order_sn: 'Z2026042200045',
    requester_staff_id: 'em_003',
    requester_name: 'Becky',
    gross_cents: 48_800,
    mode: 'pct',
    value: 25,
    discount_cents: 12_200,
    reason: 'VIP 会员长期关顾 · 老板已口头批准',
    routed_to: 'finance',
    status: 'pending',
    requested_at: '2026-04-23T09:15:00+08:00'
  },
  {
    id: 'da_003',
    order_sn: 'Z2026042200062',
    requester_staff_id: 'em_006',
    requester_name: 'Ellen',
    gross_cents: 126_800,
    mode: 'pct',
    value: 35,
    discount_cents: 44_380,
    reason: '集团大客户 · Joe 已微信批准',
    routed_to: 'boss',
    status: 'pending',
    requested_at: '2026-04-23T11:00:00+08:00'
  },
  {
    id: 'da_004',
    order_sn: 'Z2026042100088',
    requester_staff_id: 'em_009',
    requester_name: 'Hannah',
    gross_cents: 9_800,
    mode: 'cents',
    value: 2_000,
    discount_cents: 2_000,
    reason: '服务延误补偿 $20',
    routed_to: 'manager',
    status: 'rejected',
    resolved_by_name: 'Jenny',
    resolved_at: '2026-04-21T17:30:00+08:00',
    rejection_note: '补偿需走投诉流程',
    requested_at: '2026-04-21T17:20:00+08:00'
  },
  {
    id: 'da_005',
    order_sn: 'Z2026042300012',
    requester_staff_id: 'em_002',
    requester_name: 'Annie',
    gross_cents: 18_800,
    mode: 'pct',
    value: 12,
    discount_cents: 2_256,
    reason: '顾客卡金余额不足 · 申请补贴差额',
    routed_to: 'manager',
    status: 'pending',
    requested_at: '2026-04-23T14:35:00+08:00'
  }
];
