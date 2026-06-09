/**
 * A5 · Bills + Reports — domain types (fixtures-only).
 *
 * These mirror the mrrj fields documented in docs/MRRJ-REFERENCE.md §2 so the
 * fixtures below can be swapped for real API responses (SWR keeps the shape).
 * Amounts are stored in **cents (BIGINT-ish number)** per MASTER-PLAN §7 tax
 * /money conventions; formatting happens in the display layer via
 * `formatCents`.
 */

// ─── Orders / Bills ─────────────────────────────────────────────────────────

/** Order / bill type — tab key in /bills. */
export type OrderType =
  | 'consume' // 消费
  | 'topup' // 充值
  | 'open_card' // 开卡
  | 'package_sale' // 次卡销售
  | 'card_refund' // 退款
  | 'voucher'; // 作废

/** Audit status (0/1/2/3 per MRRJ-REFERENCE §2.4). */
export type AuditStatus = 0 | 1 | 2 | 3;

/** Payment item name — 28 variants in mrrj, normalised to a union here. */
export type PaymentMethod =
  | '卡金'
  | '赠送卡金'
  | '现金'
  | 'PayNow'
  | 'Visa'
  | 'Mastercard'
  | 'NETS'
  | 'GrabPay'
  | 'WeChatPay'
  | 'Alipay'
  | 'other';

export interface PaymentItem {
  name: PaymentMethod;
  amount: number; // cents
}

export interface OrderLineItem {
  id: string;
  productName: string; // project / product
  employeeName: string;
  isCommissioned: boolean;
  quantity: number;
  unitPrice: number; // cents
  subtotal: number; // cents
}

export interface Order {
  orderSn: string; // Z + yyyymmdd + 4-digit seq
  type: OrderType;
  paymentAmount: number; // cents (negative for refunds)
  /** GST (9%) INCLUDED within paymentAmount (SG GST-inclusive). Tax breakdown, not a tender line. */
  gstCents: number;
  paymentMethod: PaymentMethod;
  paymentItem: PaymentItem[]; // tender breakdown by method — sums to paymentAmount
  store: string;
  storeId: string;
  memberName: string | null; // null = walk-in
  memberId: string | null;
  serviceEmployeeName: string;
  serviceEmployeeId: string;
  settler: string; // createBy / settler
  settlerId: string;
  orderDate: string; // YYYY-MM-DD
  createTime: string; // YYYY-MM-DD HH:MM:SS SGT
  audit: AuditStatus;
  extension?: Record<string, unknown>;
  items: OrderLineItem[];
  /** for refunds, reference to the original order sn */
  refundOfOrderSn?: string;
}

// ─── Reports · Employee P&L ────────────────────────────────────────────────

export type Nationality = 'SGP' | 'MYS' | 'CHN' | 'other';

/**
 * Employee P&L row — the shape behind `v_employee_pnl_3y`. Sort default =
 * profit3y DESC. Reports page adds filters on top (nationality / store /
 * hasSalary toggle).
 */
export interface EmployeePnlRow {
  id: string;
  name: string;
  nationality: Nationality;
  stores: string[];
  /** ⭐ serviceCountConsume — manual-service order count (see MRRJ-REF §2.2) */
  serviceCountConsume: number;
  serviceRevenueCents: number;
  monthlyBaseCents: number | null; // null when hasSalary = false
  monthlyTotalCostCents: number; // BUSINESS-RULES formula
  estTotalCost3yCents: number;
  profit3yCents: number; // serviceRevenue − estTotalCost3y (signed)
  refundTouches: number;
  hasSalary: boolean;
}

// ─── Reports · RFM ─────────────────────────────────────────────────────────

export type RfmBucket =
  | 'Champion'
  | 'Loyal'
  | 'Regular'
  | 'New'
  | 'AtRisk'
  | 'Lost'
  | 'Dead'
  | 'Others';

export interface RfmSegment {
  bucket: RfmBucket;
  count: number;
  avgBalanceCents: number;
  avgConsumeCount: number;
}

// ─── Reports · Store P&L ───────────────────────────────────────────────────

export interface StorePnlRow {
  id: string;
  name: string;
  grossRevenueCents: number;
  consumeRevenueCents: number;
  topupRevenueCents: number;
  packageSaleCents: number;
  refundsCents: number;
  employeeCostCents: number;
  netProfitCents: number; // gross - refunds - employeeCost
  activeDays: number; // < 500 = probably closed
}

// ─── Reports · Audit findings ──────────────────────────────────────────────

export interface EarlyRefundFinding {
  id: string;
  orderSn: string;
  store: string;
  amountCents: number;
  refundTimeSgt: string;
  employeeName: string;
  employeeId: string;
}

export interface MemberConsumeAmountFinding {
  id: string;
  memberId: string;
  memberName: string;
  mobile: string;
  recordedConsumeCents: number;
  actualSumCents: number;
  diffCents: number;
}

export interface MemberConsumeCountFinding {
  id: string;
  memberId: string;
  memberName: string;
  mobile: string;
  recordedCount: number;
  actualCount: number;
  diff: number;
}

export interface PaymentVariantFinding {
  id: string;
  rawName: string; // 28 variants e.g. '现金 ' with trailing space
  normalisedTo: PaymentMethod;
  occurrences: number;
  totalAmountCents: number;
}
