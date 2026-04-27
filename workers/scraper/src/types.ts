// ─────────────────────────────────────────────────────────────
// Worker env (bindings come from wrangler.toml)
// ─────────────────────────────────────────────────────────────
export interface Env {
  DB: D1Database;
  TOKENS: KVNamespace;
  STATE: KVNamespace;
  BACKUPS: R2Bucket;
  SCRAPE_QUEUE: Queue<ScrapeJob>;

  // secrets (via `wrangler secret put`)
  MRRJ_MOBILE: string;
  MRRJ_PASSWORD: string;
  CRON_SECRET: string;
}

// ─────────────────────────────────────────────────────────────
// Queue job shape — one msg = one endpoint × one store × one day
// ─────────────────────────────────────────────────────────────
export type Endpoint =
  | "members"
  | "orders"
  | "stores"
  | "employees"
  | "payments"
  | "refunds"
  | "commissions"
  | "vouchers"
  | "stocks"
  | "attendance"
  | "salaries"
  | "products";

export const ALL_ENDPOINTS: Endpoint[] = [
  "members",
  "orders",
  "stores",
  "employees",
  "payments",
  "refunds",
  "commissions",
  "vouchers",
  "stocks",
  "attendance",
  "salaries",
  "products",
];

export interface ScrapeJob {
  runId: string;          // correlates all 192 jobs from one cron fire
  endpoint: Endpoint;
  storeId: string;        // mrrj store id
  date: string;           // YYYY-MM-DD (target day, usually yesterday)
  full: boolean;          // true = bootstrap full historical pull
  attempt: number;        // 1-based, incremented on retry
}

// ─────────────────────────────────────────────────────────────
// MRRJ auth (2026-04-22 · captured real login payload)
// ─────────────────────────────────────────────────────────────
export interface MrrjAuth {
  jwt: string;            // placed raw (no "Bearer ") in `authorization:` header
  userId: string;         // api-userid header
  topEnterpriseId: string;// api-store-id + store-id header (enterprise 顶层 id)
  storeId: string;        // 首店 id (首 store of storeAndEnterpriseList)
  expiresAt: number;      // epoch ms
}

// ─────────────────────────────────────────────────────────────
// Upstream generic record envelope
// (real shape TBD —填入 cURL 样本后再把 any 收紧)
// ─────────────────────────────────────────────────────────────
export interface MrrjRecord {
  [k: string]: unknown;
}

export interface MrrjPage {
  records: MrrjRecord[];
  total: number;
  page: number;
  pageSize: number;
}

// ─────────────────────────────────────────────────────────────
// D1 row shapes (mirror migrations/0001_init.sql)
// ─────────────────────────────────────────────────────────────
export interface StoreRow {
  id: string;
  tenant_id: string;
  name: string;
  address: string | null;
  phone: string | null;
  gst_registered: 0 | 1;
  top_payment: string | null;
  active_days: number | null;
  raw_json: string;
}

export interface EmployeeRow {
  id: string;
  tenant_id: string;
  name: string;
  mobile: string | null;
  nric_hash: string | null;
  role: string | null;
  nationality: "SGP" | "MYS" | "CHN" | "other" | null;
  home_store_id: string | null;
  stores_json: string | null;
  monthly_base_cents: number | null;
  commission_rate_bp: number | null;
  levy_cents_monthly: number | null;
  has_salary: 0 | 1;
  status: "active" | "resigned";
  hired_at: string | null;
  resigned_at: string | null;
  raw_json: string;
}

export interface MemberRow {
  id: string;
  tenant_id: string;
  name: string | null;
  mobile: string | null;
  mobile_hash: string | null;
  home_store_id: string | null;
  gender: string | null;
  birthday: string | null;
  balance_cents: number;
  consume_count: number;
  last_visit: string | null;
  rfm_bucket: string | null;
  status: string;
  raw_json: string;
}

export interface OrderRow {
  order_sn: string;
  tenant_id: string;
  type: "consume" | "topup" | "package_sale" | "open_card" | "card_refund" | "voucher" | string;
  store_id: string;
  member_id: string | null;
  employee_id: string | null;
  employee_assist: string | null;
  amount_cents: number;
  payment_method: string | null;
  items_json: string | null;
  is_refund: 0 | 1;
  refund_ref_sn: string | null;
  create_time: string;
  raw_json: string;
}

// ─────────────────────────────────────────────────────────────
// scrape_log
// ─────────────────────────────────────────────────────────────
export interface ScrapeLogRow {
  run_id: string;
  endpoint: Endpoint;
  store_id: string | null;
  target_date: string | null;
  status: "pending" | "running" | "ok" | "failed";
  record_count: number | null;
  bytes_written: number | null;
  r2_key: string | null;
  error: string | null;
  started_at: string | null;
  finished_at: string | null;
}
