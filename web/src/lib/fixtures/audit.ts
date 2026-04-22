/**
 * Audit findings fixture — mirrors the mrrj dashboard auditFindings JSON
 * shape (see MRRJ-REFERENCE §2.5 / dashboard HTML):
 *
 * - Early-morning refunds before 06:00 SGT > $100 — 183 entries
 * - Members with recorded `consumeAmount` vs actual order sum diff > $500
 *   — 3,380 entries
 * - Members with recorded `consumeCount` vs actual order count diff > 5
 * - Payment method variant normalisation suggestions — 28 raw variants
 *
 * For the UI we materialise first 100 rows of each so tables paginate; counts
 * reflect the true totals and show in the header.
 */

import type {
  EarlyRefundFinding,
  MemberConsumeAmountFinding,
  MemberConsumeCountFinding,
  PaymentVariantFinding,
  PaymentMethod
} from './types';
import { seededRandom, pick } from './format';

const EMPLOYEES = [
  { id: 'E001', name: '陈美玲' },
  { id: 'E002', name: '王丽娜' },
  { id: 'E007', name: 'Nurul Huda' },
  { id: 'E010', name: '周雪梅' },
  { id: 'E014', name: '吴桂芳' },
  { id: 'E017', name: 'Nisha Devi' },
  { id: 'E020', name: 'Jessie Lim' }
];
const STORES = [
  '牛车水店',
  '乌节路店',
  '勿洛店',
  '芽笼店',
  '三巴旺店',
  '淡滨尼店'
];

function buildEarlyRefunds(): EarlyRefundFinding[] {
  const rand = seededRandom(1830001);
  const out: EarlyRefundFinding[] = [];
  for (let i = 0; i < 100; i++) {
    const hour = Math.floor(rand() * 6); // 00-05
    const minute = Math.floor(rand() * 60);
    const day = 1 + Math.floor(rand() * 28);
    const month = 1 + Math.floor(rand() * 6);
    const emp = pick(EMPLOYEES, rand);
    const store = pick(STORES, rand);
    const amount = -Math.round((100 + rand() * 1800) * 100);
    out.push({
      id: `AR${i + 1}`,
      orderSn: `Z2026${String(month).padStart(2, '0')}${String(day).padStart(2, '0')}${String(i + 1).padStart(4, '0')}`,
      store,
      amountCents: amount,
      refundTimeSgt: `2026-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')} ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00`,
      employeeName: emp.name,
      employeeId: emp.id
    });
  }
  return out;
}

const MEMBER_NAMES = [
  '李建国',
  'David Ng',
  '陈太太',
  'Rebecca Tan',
  '黄先生',
  'Siti Nurhaliza',
  '王女士',
  'Michael Wong',
  '张小姐',
  'Jennifer Lee',
  '林老师',
  'Daniel Koh',
  '周先生',
  'Samantha Chua',
  '赵女士',
  'Benjamin Ho',
  '刘老板',
  'Angela Sim',
  '孙女士',
  'Kelvin Teo'
];

function buildConsumeAmount(): MemberConsumeAmountFinding[] {
  const rand = seededRandom(3380007);
  const out: MemberConsumeAmountFinding[] = [];
  for (let i = 0; i < 100; i++) {
    const name = pick(MEMBER_NAMES, rand);
    const recorded = Math.round((2000 + rand() * 18000) * 100);
    const diff =
      (rand() > 0.5 ? 1 : -1) * Math.round((500 + rand() * 4000) * 100);
    const actual = recorded - diff;
    out.push({
      id: `CA${i + 1}`,
      memberId: `M${String(i + 1000).padStart(5, '0')}`,
      memberName: name,
      mobile: `+65 9${String(Math.floor(rand() * 10000000)).padStart(7, '0')}`,
      recordedConsumeCents: recorded,
      actualSumCents: actual,
      diffCents: diff
    });
  }
  return out;
}

function buildConsumeCount(): MemberConsumeCountFinding[] {
  const rand = seededRandom(5120008);
  const out: MemberConsumeCountFinding[] = [];
  for (let i = 0; i < 100; i++) {
    const name = pick(MEMBER_NAMES, rand);
    const recorded = 20 + Math.floor(rand() * 200);
    const diff = (rand() > 0.5 ? 1 : -1) * (6 + Math.floor(rand() * 30));
    const actual = recorded - diff;
    out.push({
      id: `CC${i + 1}`,
      memberId: `M${String(i + 2000).padStart(5, '0')}`,
      memberName: name,
      mobile: `+65 9${String(Math.floor(rand() * 10000000)).padStart(7, '0')}`,
      recordedCount: recorded,
      actualCount: actual,
      diff
    });
  }
  return out;
}

/** 28 raw payment-method variants Joe flagged (Chinese/English/trim issues). */
function buildPaymentVariants(): PaymentVariantFinding[] {
  const rawEntries: ReadonlyArray<[string, PaymentMethod, number, number]> = [
    ['卡金', '卡金', 18450, 42850000],
    ['卡金 ', '卡金', 320, 582000],
    ['储值金', '卡金', 128, 226000],
    ['会员卡金', '卡金', 94, 185000],
    ['现金', '现金', 8200, 18420000],
    ['Cash', '现金', 680, 1430000],
    ['现金 ', '现金', 120, 280000],
    ['PayNow', 'PayNow', 12480, 38210000],
    ['paynow', 'PayNow', 420, 995000],
    ['Pay Now', 'PayNow', 105, 245000],
    ['PAYNOW', 'PayNow', 38, 80000],
    ['Visa', 'Visa', 4200, 15480000],
    ['VISA', 'Visa', 95, 320000],
    ['Visa card', 'Visa', 42, 182000],
    ['Mastercard', 'Mastercard', 2108, 8960000],
    ['MasterCard', 'Mastercard', 180, 540000],
    ['Master', 'Mastercard', 25, 90000],
    ['NETS', 'NETS', 3200, 6840000],
    ['Nets', 'NETS', 240, 490000],
    ['nets', 'NETS', 88, 182000],
    ['GrabPay', 'GrabPay', 980, 2280000],
    ['Grab Pay', 'GrabPay', 120, 280000],
    ['grabpay', 'GrabPay', 60, 140000],
    ['WeChatPay', 'WeChatPay', 510, 1240000],
    ['WeChat', 'WeChatPay', 145, 330000],
    ['微信支付', 'WeChatPay', 92, 225000],
    ['Alipay', 'Alipay', 340, 820000],
    ['支付宝', 'Alipay', 82, 198000]
  ];
  return rawEntries.map(([raw, norm, occ, amt], i) => ({
    id: `PV${i + 1}`,
    rawName: raw,
    normalisedTo: norm,
    occurrences: occ,
    totalAmountCents: amt
  }));
}

export const EARLY_REFUNDS = buildEarlyRefunds();
export const MEMBER_CONSUME_AMOUNT = buildConsumeAmount();
export const MEMBER_CONSUME_COUNT = buildConsumeCount();
export const PAYMENT_VARIANTS = buildPaymentVariants();

/** Dashboard headline counts (true totals — UI shows these). */
export const AUDIT_TOTALS = {
  earlyRefunds: 183,
  consumeAmount: 3380,
  consumeCount: 917,
  paymentVariants: 28
} as const;
