/**
 * Complaint fixtures — C3 · pre-backend mock.
 *
 * SLA hours are read from settings.ts (no hardcoded 24). Category list is
 * seeded with 7 items per contract requirement; C6 will make it editable.
 */

import { STORE_OPTIONS } from '@/lib/fixtures/stores';
import { COMPLAINT_SETTINGS } from './settings';

// ─── Types ───────────────────────────────────────────────────────────────────

export type ComplaintSeverity = 'P0' | 'P1' | 'P2' | 'P3';
export type ComplaintStatus =
  | 'received'
  | 'in_review'
  | 'resolved'
  | 'escalated'
  | 'closed';

export interface ComplaintCategory {
  id: string;
  label: string;
  description: string;
  defaultSeverity: ComplaintSeverity;
}

export interface Complaint {
  id: string;
  submittedAt: string;
  storeId: string;
  /** Staff member targeted (optional — customer may not know name) */
  staffTargetName?: string;
  /** Customer name from form */
  customerName: string;
  /**
   * Masked mobile — full number never stored in fixtures per PII rule.
   * Real backend encrypts and stores with PDPA controls.
   */
  customerMaskedMobile: string;
  categoryId: string;
  description: string;
  severity: ComplaintSeverity;
  status: ComplaintStatus;
  assignedToStaffName?: string;
  escalatedToBoss: boolean;
  resolutionNotes?: string;
  resolvedAt?: string;
  satisfactionScore?: number; // 1-5
  /** SLA deadline derived from submittedAt + settings.default_sla_hours */
  slaDeadline: string;
  slaBreached: boolean;
}

// ─── Category seed (7 items per contract · C6 makes it editable) ─────────────

export const COMPLAINT_CATEGORIES: ComplaintCategory[] = [
  {
    id: 'cat_service_quality',
    label: '服务质量',
    description: '剪发 / 染发 / 烫发效果不达预期',
    defaultSeverity: 'P1'
  },
  {
    id: 'cat_staff_attitude',
    label: '员工态度',
    description: '员工服务态度差、不礼貌',
    defaultSeverity: 'P1'
  },
  {
    id: 'cat_wait_time',
    label: '等待时间',
    description: '等候时间过长、预约不准时',
    defaultSeverity: 'P2'
  },
  {
    id: 'cat_billing',
    label: '账单 / 收费争议',
    description: '收费与报价不符、卡金余额异常',
    defaultSeverity: 'P1'
  },
  {
    id: 'cat_hygiene',
    label: '卫生问题',
    description: '店内卫生环境不达标、工具不洁',
    defaultSeverity: 'P0'
  },
  {
    id: 'cat_product_allergy',
    label: '产品过敏 / 损伤',
    description: '染发产品引起过敏、头皮损伤',
    defaultSeverity: 'P0'
  },
  {
    id: 'cat_other',
    label: '其他',
    description: '不属于以上类别的问题',
    defaultSeverity: 'P2'
  }
];

export function categoryLabel(id: string): string {
  return COMPLAINT_CATEGORIES.find((c) => c.id === id)?.label ?? id;
}

// ─── SLA helpers ─────────────────────────────────────────────────────────────

function addHours(iso: string, hours: number): string {
  const d = new Date(iso);
  d.setHours(d.getHours() + hours);
  return d.toISOString();
}

function isSlaBreached(deadline: string): boolean {
  return new Date(deadline) < new Date('2026-04-23T12:00:00+08:00');
}

function makeSla(submittedAt: string): { deadline: string; breached: boolean } {
  const deadline = addHours(submittedAt, COMPLAINT_SETTINGS.default_sla_hours);
  return { deadline, breached: isSlaBreached(deadline) };
}

// ─── Complaint fixtures ───────────────────────────────────────────────────────

const stores = STORE_OPTIONS.map((s) => s.id);

function storeAt(i: number): string {
  return stores[i % stores.length]!;
}

const MASKED_MOBILE = '+65 **** 8888';

const BASE_COMPLAINTS: Array<
  Omit<Complaint, 'slaDeadline' | 'slaBreached'>
> = [
  {
    id: 'CMP-2026-001',
    submittedAt: '2026-04-22T09:14:00+08:00',
    storeId: storeAt(0),
    customerName: '林*',
    customerMaskedMobile: MASKED_MOBILE,
    categoryId: 'cat_service_quality',
    description: '染发后颜色不均匀，和图片差太远，要求免费补救。',
    severity: 'P1',
    status: 'in_review',
    assignedToStaffName: 'Amy Tan',
    escalatedToBoss: false
  },
  {
    id: 'CMP-2026-002',
    submittedAt: '2026-04-21T14:30:00+08:00',
    storeId: storeAt(1),
    staffTargetName: 'Rachel Lim',
    customerName: 'C*',
    customerMaskedMobile: MASKED_MOBILE,
    categoryId: 'cat_staff_attitude',
    description: '发型师态度冷漠，做头发时一直玩手机，非常不专业。',
    severity: 'P1',
    status: 'escalated',
    assignedToStaffName: 'Rachel Lim',
    escalatedToBoss: true
  },
  {
    id: 'CMP-2026-003',
    submittedAt: '2026-04-20T11:00:00+08:00',
    storeId: storeAt(2),
    customerName: 'S*',
    customerMaskedMobile: MASKED_MOBILE,
    categoryId: 'cat_wait_time',
    description: '预约下午 2 点，等了 1 小时才轮到，完全没有准时概念。',
    severity: 'P2',
    status: 'resolved',
    assignedToStaffName: 'Serena Goh',
    escalatedToBoss: false,
    resolutionNotes: '已向客户道歉，赠送 $20 代金券。',
    resolvedAt: '2026-04-21T10:00:00+08:00',
    satisfactionScore: 3
  },
  {
    id: 'CMP-2026-004',
    submittedAt: '2026-04-19T16:45:00+08:00',
    storeId: storeAt(3),
    staffTargetName: 'Priya Raj',
    customerName: 'A*',
    customerMaskedMobile: MASKED_MOBILE,
    categoryId: 'cat_billing',
    description: '结账时多收了 $30，员工说是价格更新了但没有提前告知。',
    severity: 'P1',
    status: 'resolved',
    assignedToStaffName: 'Priya Raj',
    escalatedToBoss: false,
    resolutionNotes: '已全额退款 $30 到原支付方式。',
    resolvedAt: '2026-04-20T09:30:00+08:00',
    satisfactionScore: 4
  },
  {
    id: 'CMP-2026-005',
    submittedAt: '2026-04-22T08:00:00+08:00',
    storeId: storeAt(4),
    customerName: '张*',
    customerMaskedMobile: MASKED_MOBILE,
    categoryId: 'cat_product_allergy',
    description: '染发后头皮严重过敏红肿，要求赔偿医疗费。',
    severity: 'P0',
    status: 'escalated',
    escalatedToBoss: true,
    assignedToStaffName: 'Angela Chan'
  },
  {
    id: 'CMP-2026-006',
    submittedAt: '2026-04-22T10:20:00+08:00',
    storeId: storeAt(5),
    customerName: 'J*',
    customerMaskedMobile: MASKED_MOBILE,
    categoryId: 'cat_hygiene',
    description: '发现剪发工具没有消毒，明显用过没清洁直接再用。',
    severity: 'P0',
    status: 'received',
    escalatedToBoss: true
  },
  {
    id: 'CMP-2026-007',
    submittedAt: '2026-04-18T13:00:00+08:00',
    storeId: storeAt(6),
    customerName: '陈*',
    customerMaskedMobile: MASKED_MOBILE,
    categoryId: 'cat_service_quality',
    description: '烫发后头发严重受损，断发明显，花了 $280 结果头发变差了。',
    severity: 'P1',
    status: 'resolved',
    assignedToStaffName: 'Jenny Wu',
    escalatedToBoss: false,
    resolutionNotes: '安排免费修复护理，并赠送 $100 卡金补偿。',
    resolvedAt: '2026-04-20T14:00:00+08:00',
    satisfactionScore: 4
  },
  {
    id: 'CMP-2026-008',
    submittedAt: '2026-04-16T15:20:00+08:00',
    storeId: storeAt(0),
    customerName: 'G*',
    customerMaskedMobile: MASKED_MOBILE,
    categoryId: 'cat_wait_time',
    description: '预约了 3 点，门店说要等 40 分钟，影响下午的安排。',
    severity: 'P2',
    status: 'closed',
    assignedToStaffName: 'Amy Tan',
    escalatedToBoss: false,
    resolutionNotes: '已道歉，此后加强预约管理。',
    resolvedAt: '2026-04-17T09:00:00+08:00',
    satisfactionScore: 3
  },
  {
    id: 'CMP-2026-009',
    submittedAt: '2026-04-22T11:55:00+08:00',
    storeId: storeAt(1),
    customerName: 'P*',
    customerMaskedMobile: MASKED_MOBILE,
    categoryId: 'cat_billing',
    description: '充值 $500 后查不到余额，系统显示 0，要求查清楚。',
    severity: 'P1',
    status: 'in_review',
    assignedToStaffName: 'Rachel Lim',
    escalatedToBoss: false
  },
  {
    id: 'CMP-2026-010',
    submittedAt: '2026-04-12T10:00:00+08:00',
    storeId: storeAt(2),
    customerName: 'M*',
    customerMaskedMobile: MASKED_MOBILE,
    categoryId: 'cat_other',
    description: '停车场导航有问题，每次来都找不到，希望更新地址信息。',
    severity: 'P3',
    status: 'closed',
    assignedToStaffName: 'Serena Goh',
    escalatedToBoss: false,
    resolutionNotes: '已更新 Google Maps pin，发短信告知客户。',
    resolvedAt: '2026-04-13T11:00:00+08:00',
    satisfactionScore: 5
  }
];

export const MOCK_COMPLAINTS: Complaint[] = BASE_COMPLAINTS.map((c) => {
  const { deadline, breached } = makeSla(c.submittedAt);
  return { ...c, slaDeadline: deadline, slaBreached: breached };
});

// ─── Helpers ─────────────────────────────────────────────────────────────────

export function getComplaint(id: string): Complaint | undefined {
  return MOCK_COMPLAINTS.find((c) => c.id === id);
}

export function slaPercent(c: Complaint): number {
  const total = COMPLAINT_SETTINGS.default_sla_hours * 3_600_000;
  const elapsed = new Date(c.slaDeadline).getTime() - new Date(c.submittedAt).getTime() - total;
  const used = total + elapsed; // time elapsed = total - remaining
  const pct = Math.min(100, Math.max(0, Math.round((used / total) * 100)));
  return c.slaBreached ? 100 : pct;
}
