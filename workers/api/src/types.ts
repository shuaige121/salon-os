export interface Env {
  DB: D1Database;
  CACHE: KVNamespace;
  API_READ_KEY?: string;
}

export interface ApiErrorBody {
  error: string;
  code: string;
}

export interface Overview {
  generatedAt: string;
  totalMembers: number;
  totalOrders: number;
  totalBalance: number;
  totalCharge: number;
  active30: number;
  active365: number;
  dormantCount: number;
  storeCount: number;
  employeeCount: number;
  withSalaryCount: number;
  topVIPCount: number;
  atRiskCount: number;
  bdVIPCount: number;
  monthlyOrderCounts: Array<[string, number]>;
  rfmBuckets: Record<string, number>;
  paymentVariants: Array<[string, number]>;
}

export interface EmployeeSummary {
  name: string;
  stores: string[];
  serviceOrders: number;
  serviceRevenue: number;
  createOrders: number;
  createAmount: number;
  refundTouches: number;
  monthlyBase: number | null;
  monthlyTotalCost: number | null;
  estTotalCost3y: number | null;
  profit3y: number | null;
  hasSalary: boolean;
}

export interface StoreSummary {
  name: string;
  orders: number;
  consumeRevenue: number;
  topupRevenue: number;
  packageSale: number;
  openCard: number;
  refunds: number;
  grossRevenue: number;
  memberCount: number;
  memberBalance: number;
  dormantBalance: number;
  dormantPct: number;
  maxDay: number;
  activeDays: number;
  topPayment: string | null;
}

export type OrderType =
  | "consume"
  | "topup"
  | "package_sale"
  | "open_card"
  | "card_refund"
  | "package_refund"
  | "sales_return"
  | "withdrawal"
  | "repayment"
  | "gift_exchange"
  | "coupon_giving"
  | "package_delay";
