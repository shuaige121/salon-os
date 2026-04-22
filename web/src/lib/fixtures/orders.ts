/**
 * 500 mock orders covering all 6 types (consume / topup / open_card /
 * package_sale / card_refund / voucher). Seeded deterministic so the table
 * looks the same across reloads — A2 cashier can swap for a real API.
 */

import type {
  AuditStatus,
  Order,
  OrderLineItem,
  OrderType,
  PaymentItem,
  PaymentMethod
} from './types';
import { pick, seededRandom, weighted } from './format';

const STORES = [
  { id: 'S01', name: '牛车水店' },
  { id: 'S02', name: '乌节路店' },
  { id: 'S03', name: '裕廊东店' },
  { id: 'S04', name: '淡滨尼店' },
  { id: 'S05', name: '兀兰店' },
  { id: 'S06', name: '义顺店' },
  { id: 'S07', name: '勿洛店' },
  { id: 'S08', name: '宏茂桥店' },
  { id: 'S09', name: '后港店' },
  { id: 'S10', name: '武吉班让店' },
  { id: 'S11', name: '三巴旺店' },
  { id: 'S12', name: '加东店' },
  { id: 'S13', name: '红山店' },
  { id: 'S14', name: '芽笼店' },
  { id: 'S15', name: '小印度店' },
  { id: 'S16', name: '金文泰店' }
] as const;

const EMPLOYEES = [
  { id: 'E001', name: '陈美玲' },
  { id: 'E002', name: '王丽娜' },
  { id: 'E003', name: 'Priya Nair' },
  { id: 'E004', name: 'Siti Aminah' },
  { id: 'E005', name: '张婷婷' },
  { id: 'E006', name: '李小芳' },
  { id: 'E007', name: 'Nurul Huda' },
  { id: 'E008', name: '刘敏' },
  { id: 'E009', name: 'Kavitha Rao' },
  { id: 'E010', name: '周雪梅' },
  { id: 'E011', name: '林佳宜' },
  { id: 'E012', name: '黄晓红' },
  { id: 'E013', name: 'Tan Hui Min' },
  { id: 'E014', name: '吴桂芳' },
  { id: 'E015', name: '何静' },
  { id: 'E016', name: '孙丽华' },
  { id: 'E017', name: 'Nisha Devi' },
  { id: 'E018', name: '沈丽丽' },
  { id: 'E019', name: 'Yanti Widya' },
  { id: 'E020', name: 'Jessie Lim' }
] as const;

const MEMBERS = [
  { id: 'M0001', name: '李建国' },
  { id: 'M0002', name: 'David Ng' },
  { id: 'M0003', name: '陈太太' },
  { id: 'M0004', name: 'Rebecca Tan' },
  { id: 'M0005', name: '黄先生' },
  { id: 'M0006', name: 'Siti Nurhaliza' },
  { id: 'M0007', name: '王女士' },
  { id: 'M0008', name: 'Michael Wong' },
  { id: 'M0009', name: '张小姐' },
  { id: 'M0010', name: 'Jennifer Lee' },
  { id: 'M0011', name: '林老师' },
  { id: 'M0012', name: 'Daniel Koh' },
  { id: 'M0013', name: '周先生' },
  { id: 'M0014', name: 'Samantha Chua' },
  { id: 'M0015', name: '赵女士' },
  { id: 'M0016', name: 'Benjamin Ho' },
  { id: 'M0017', name: '刘老板' },
  { id: 'M0018', name: 'Angela Sim' },
  { id: 'M0019', name: '孙女士' },
  { id: 'M0020', name: 'Kelvin Teo' }
] as const;

const SERVICES = [
  { name: '洗剪吹', basePrice: 4800 },
  { name: '染发 (短发)', basePrice: 12800 },
  { name: '染发 (长发)', basePrice: 18800 },
  { name: '烫发 (数码)', basePrice: 28800 },
  { name: '烫发 (陶瓷)', basePrice: 22800 },
  { name: '护理 (基础)', basePrice: 6800 },
  { name: '护理 (深层)', basePrice: 12800 },
  { name: '刘海修剪', basePrice: 1500 },
  { name: '头皮理疗', basePrice: 9800 },
  { name: '接发', basePrice: 48800 }
] as const;

const CARD_PACKAGES = [
  { name: '充值 $500', amount: 50000 },
  { name: '充值 $1,000', amount: 100000 },
  { name: '充值 $2,000', amount: 200000 },
  { name: '充值 $5,000', amount: 500000 }
] as const;

const PACKAGE_PRODUCTS = [
  { name: '洗剪吹 10 次卡', amount: 40000 },
  { name: '染烫 5 次卡', amount: 120000 },
  { name: '护理 20 次卡', amount: 100000 }
] as const;

const ORDER_TYPES: ReadonlyArray<readonly [OrderType, number]> = [
  ['consume', 60],
  ['topup', 14],
  ['open_card', 8],
  ['package_sale', 6],
  ['card_refund', 8],
  ['voucher', 4]
];

function orderSnFromDate(date: Date, seq: number) {
  const y = date.getFullYear();
  const m = `${date.getMonth() + 1}`.padStart(2, '0');
  const d = `${date.getDate()}`.padStart(2, '0');
  return `Z${y}${m}${d}${String(seq).padStart(4, '0')}`;
}

function formatDateTime(date: Date) {
  const y = date.getFullYear();
  const m = `${date.getMonth() + 1}`.padStart(2, '0');
  const d = `${date.getDate()}`.padStart(2, '0');
  const hh = `${date.getHours()}`.padStart(2, '0');
  const mm = `${date.getMinutes()}`.padStart(2, '0');
  const ss = `${date.getSeconds()}`.padStart(2, '0');
  return `${y}-${m}-${d} ${hh}:${mm}:${ss}`;
}

function formatDate(date: Date) {
  return formatDateTime(date).slice(0, 10);
}

function buildPaymentItems(
  total: number,
  rand: () => number,
  isRefund: boolean
): { items: PaymentItem[]; method: PaymentMethod } {
  const methods: ReadonlyArray<readonly [PaymentMethod, number]> = [
    ['卡金', 42],
    ['现金', 14],
    ['PayNow', 20],
    ['Visa', 8],
    ['Mastercard', 4],
    ['NETS', 6],
    ['GrabPay', 3],
    ['WeChatPay', 2],
    ['Alipay', 1]
  ];
  const main = weighted(methods, rand);
  const gstRate = 9 / 109;
  const absTotal = Math.abs(total);
  const gstCents = Math.round(absTotal * gstRate);
  const netCents = absTotal - gstCents;
  const sign = isRefund ? -1 : 1;
  const items: PaymentItem[] = [
    { name: main, amount: sign * netCents },
    { name: 'GST', amount: sign * gstCents }
  ];
  return { items, method: main };
}

function buildLineItems(
  type: OrderType,
  amountCents: number,
  employeeName: string,
  rand: () => number
): OrderLineItem[] {
  if (type === 'consume') {
    const n = Math.max(1, Math.floor(rand() * 3) + 1);
    const items: OrderLineItem[] = [];
    let remaining = amountCents;
    for (let i = 0; i < n; i++) {
      const svc = pick(SERVICES, rand);
      const share =
        i === n - 1 ? remaining : Math.floor(remaining * (0.35 + rand() * 0.4));
      remaining -= share;
      items.push({
        id: `L${i + 1}`,
        productName: svc.name,
        employeeName,
        isCommissioned: rand() > 0.2,
        quantity: 1,
        unitPrice: share,
        subtotal: share
      });
    }
    return items;
  }
  if (type === 'topup') {
    const pkg = pick(CARD_PACKAGES, rand);
    return [
      {
        id: 'L1',
        productName: pkg.name,
        employeeName,
        isCommissioned: true,
        quantity: 1,
        unitPrice: amountCents,
        subtotal: amountCents
      }
    ];
  }
  if (type === 'open_card') {
    return [
      {
        id: 'L1',
        productName: '开卡 · 首充',
        employeeName,
        isCommissioned: true,
        quantity: 1,
        unitPrice: amountCents,
        subtotal: amountCents
      }
    ];
  }
  if (type === 'package_sale') {
    const pkg = pick(PACKAGE_PRODUCTS, rand);
    return [
      {
        id: 'L1',
        productName: pkg.name,
        employeeName,
        isCommissioned: true,
        quantity: 1,
        unitPrice: amountCents,
        subtotal: amountCents
      }
    ];
  }
  if (type === 'card_refund') {
    return [
      {
        id: 'L1',
        productName: '卡金退款',
        employeeName,
        isCommissioned: false,
        quantity: 1,
        unitPrice: amountCents,
        subtotal: amountCents
      }
    ];
  }
  // voucher
  return [
    {
      id: 'L1',
      productName: '作废订单',
      employeeName,
      isCommissioned: false,
      quantity: 1,
      unitPrice: amountCents,
      subtotal: amountCents
    }
  ];
}

function chooseAmountCents(type: OrderType, rand: () => number): number {
  switch (type) {
    case 'consume':
      return Math.round((20 + rand() * 480) * 100);
    case 'topup':
      return pick(CARD_PACKAGES, rand).amount;
    case 'open_card':
      return pick(CARD_PACKAGES, rand).amount;
    case 'package_sale':
      return pick(PACKAGE_PRODUCTS, rand).amount;
    case 'card_refund': {
      const pkg = pick(CARD_PACKAGES, rand);
      return -pkg.amount;
    }
    case 'voucher':
      return -Math.round((30 + rand() * 200) * 100);
  }
}

function pickHour(type: OrderType, rand: () => number): number {
  // Mostly 10-22h SGT; a small slice of early-morning suspects for audits.
  if (type === 'card_refund' && rand() < 0.18) {
    return Math.floor(rand() * 6); // 00:00-05:59 → early refund finding
  }
  return 10 + Math.floor(rand() * 13); // 10:00-22:59
}

/** Build 500 deterministic orders. Seeded, stable across reloads. */
function buildOrders(): Order[] {
  const rand = seededRandom(20260422);
  const orders: Order[] = [];
  const seqByDay = new Map<string, number>();
  const start = new Date(Date.UTC(2025, 9, 1, 2, 0, 0)); // 2025-10-01 SGT

  for (let i = 0; i < 500; i++) {
    const daysOffset = Math.floor(rand() * 200); // ~200 days span
    const date = new Date(start.getTime() + daysOffset * 86400 * 1000);
    const type = weighted(ORDER_TYPES, rand);
    const hour = pickHour(type, rand);
    date.setUTCHours(hour - 8); // store in UTC, render in SGT
    date.setUTCMinutes(Math.floor(rand() * 60));
    date.setUTCSeconds(Math.floor(rand() * 60));

    const dateStr = formatDate(date);
    const seq = (seqByDay.get(dateStr) ?? 0) + 1;
    seqByDay.set(dateStr, seq);
    const sn = orderSnFromDate(date, seq);

    const storeObj = pick(STORES, rand);
    const empObj = pick(EMPLOYEES, rand);
    const settlerObj = rand() > 0.4 ? pick(EMPLOYEES, rand) : empObj;
    const useMember = type !== 'consume' ? true : rand() > 0.3;
    const memberObj = useMember ? pick(MEMBERS, rand) : null;

    const amount = chooseAmountCents(type, rand);
    const isRefund = amount < 0;
    const { items: payItems, method } = buildPaymentItems(amount, rand, isRefund);

    // Audit state: mostly normal; a few voided / abnormal.
    let audit: AuditStatus = 1; // reviewed
    if (type === 'voucher') audit = 2;
    if (type === 'card_refund' && hour < 6) audit = 3;
    if (rand() < 0.05 && type !== 'voucher') audit = 0;

    const lineItems = buildLineItems(type, amount, empObj.name, rand);

    const extension: Record<string, unknown> = {
      source: 'pos',
      terminal: `T-${storeObj.id}-01`,
      ...(type === 'topup' ? { giftCents: Math.round(amount * 0.08) } : {})
    };

    const order: Order = {
      orderSn: sn,
      type,
      paymentAmount: amount,
      paymentMethod: method,
      paymentItem: payItems,
      store: storeObj.name,
      storeId: storeObj.id,
      memberName: memberObj ? memberObj.name : null,
      memberId: memberObj ? memberObj.id : null,
      serviceEmployeeName: empObj.name,
      serviceEmployeeId: empObj.id,
      settler: settlerObj.name,
      settlerId: settlerObj.id,
      orderDate: dateStr,
      createTime: formatDateTime(date),
      audit,
      extension,
      items: lineItems,
      ...(type === 'card_refund' && orders[Math.max(0, orders.length - 1)]
        ? { refundOfOrderSn: orders[orders.length - 1]?.orderSn }
        : {})
    };
    orders.push(order);
  }
  // Sort newest first (common UX).
  orders.sort((a, b) => (a.createTime < b.createTime ? 1 : -1));
  return orders;
}

export const ORDERS: Order[] = buildOrders();

export const STORE_OPTIONS = STORES.map((s) => ({ id: s.id, name: s.name }));
export const EMPLOYEE_OPTIONS = EMPLOYEES.map((e) => ({
  id: e.id,
  name: e.name
}));
export const PAYMENT_METHOD_OPTIONS: PaymentMethod[] = [
  '卡金',
  '现金',
  'PayNow',
  'Visa',
  'Mastercard',
  'NETS',
  'GrabPay',
  'WeChatPay',
  'Alipay'
];

export function findOrder(sn: string): Order | undefined {
  return ORDERS.find((o) => o.orderSn === sn);
}
