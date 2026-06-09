/**
 * Canonical employee registry — the SINGLE source of truth for employee
 * identity (id → name → nationality) across ALL fixtures.
 *
 * Previously orders.ts, reports.ts and staff.ts each invented their own E0xx →
 * name mapping, so the same code (e.g. E003) was a different person in each.
 * `buildEmployeePnlFromOrders` joined them on id and silently misattributed one
 * person's revenue/refunds to a differently-named, different-nationality row.
 * Keying every fixture off THIS registry makes E0xx mean one person everywhere.
 *
 * Client-safe: identity only (no NRIC/mobile). 60 employees, round-robin
 * interleaved across nationalities so any prefix (orders uses 20, staff uses 50,
 * reports uses all 60) still gets a representative SGP/MYS/CHN/other mix.
 */
import type { Nationality } from './types';

export interface EmployeeIdentity {
  id: string; // E001..E060
  name: string;
  nationality: Nationality;
}

const NAMES_CN = [
  '陈美玲', '王丽娜', '张婷婷', '李小芳', '刘敏', '周雪梅', '林佳宜', '黄晓红',
  '吴桂芳', '何静', '孙丽华', '沈丽丽', '赵秀英', '钱玉兰', '孙春梅', '许玉芬',
  '郑婉婷', '马晓霞', '冯春华', '朱梅兰', '韩桂珍', '高慧娟', '徐雅兰', '马红',
  '宋玲玲', '尹翠花', '董秋霞', '邓素芬', '唐爱华', '魏玉梅'
];
const NAMES_MY = [
  'Siti Aminah', 'Nurul Huda', 'Yanti Widya', 'Fatimah Zahra', 'Ratna Sari',
  'Noraini Zulkifli', 'Aisyah Hassan', 'Roslina Abdullah', 'Mariam Sulaiman',
  'Zainab Rashid', 'Halimah Yaacob', 'Norliza Othman'
];
const NAMES_IN = [
  'Priya Nair', 'Kavitha Rao', 'Nisha Devi', 'Lakshmi Iyer', 'Meera Krishnan',
  'Sunita Murthy', 'Anitha Das', 'Deepa Ramesh'
];
const NAMES_SG = [
  'Jessie Lim', 'Tan Hui Min', 'Michelle Ong', 'Angela Goh', 'Serene Chua',
  'Evelyn Koh', 'Vivian Tan', 'Pamela Ng', 'Debbie Sim', 'Stephanie Yeo'
];

function build(): EmployeeIdentity[] {
  const queues: Array<{ nat: Nationality; names: string[] }> = [
    { nat: 'CHN', names: [...NAMES_CN] },
    { nat: 'MYS', names: [...NAMES_MY] },
    { nat: 'other', names: [...NAMES_IN] },
    { nat: 'SGP', names: [...NAMES_SG] }
  ];
  const total = queues.reduce((a, q) => a + q.names.length, 0);
  const out: EmployeeIdentity[] = [];
  // Round-robin across pools, skipping exhausted ones, so every prefix mixes
  // nationalities instead of grouping all CHN first.
  while (out.length < total) {
    for (const q of queues) {
      const name = q.names.shift();
      if (name === undefined) continue;
      out.push({
        id: `E${String(out.length + 1).padStart(3, '0')}`,
        name,
        nationality: q.nat
      });
    }
  }
  return out;
}

export const EMPLOYEE_REGISTRY: EmployeeIdentity[] = build();

export function getEmployeeIdentity(id: string): EmployeeIdentity | undefined {
  return EMPLOYEE_REGISTRY.find((e) => e.id === id);
}
