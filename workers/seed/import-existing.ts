/**
 * One-off bulk importer: local JSONL → Cloudflare D1.
 *
 * Usage (from ./seed):
 *   pnpm install
 *   CF_API_TOKEN=xxx CF_ACCOUNT_ID=xxx CF_D1_DATABASE_ID=xxx \
 *     npx tsx import-existing.ts --file ../dump/orders.jsonl --table orders --batch 500
 *
 * Flags:
 *   --file <path>     JSONL file (one upstream MRRJ record per line)
 *   --table <name>    members | orders | stores | employees
 *   --batch <N>       rows per D1 HTTP request (default 500; max ~1000 before payload limit)
 *   --dry             parse + validate only, don't write to D1
 *   --verbose         log each batch
 *
 * Uses the Cloudflare D1 HTTP REST API directly (bypasses wrangler so it's
 * portable to CI / other boxes). The SQL it generates mirrors the upserts
 * in scraper/src/consumer.ts — any schema change → update both.
 */

import { readFile } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { createInterface } from "node:readline";
import process from "node:process";

// ─────────────────────────────────────────────────────────────
// CLI
// ─────────────────────────────────────────────────────────────
interface Args {
  file: string;
  table: "members" | "orders" | "stores" | "employees";
  batch: number;
  dry: boolean;
  verbose: boolean;
}

function parseArgs(argv: string[]): Args {
  const a: Partial<Args> = { batch: 500, dry: false, verbose: false };
  for (let i = 2; i < argv.length; i++) {
    const k = argv[i];
    const v = argv[i + 1];
    switch (k) {
      case "--file":    a.file = v; i++; break;
      case "--table":   a.table = v as Args["table"]; i++; break;
      case "--batch":   a.batch = Number.parseInt(v, 10); i++; break;
      case "--dry":     a.dry = true; break;
      case "--verbose": a.verbose = true; break;
      case "--help":
      case "-h":
        console.log("usage: tsx import-existing.ts --file <jsonl> --table <members|orders|stores|employees> [--batch N] [--dry] [--verbose]");
        process.exit(0);
    }
  }
  if (!a.file || !a.table || !["members","orders","stores","employees"].includes(a.table)) {
    console.error("missing or invalid --file / --table");
    process.exit(2);
  }
  return a as Args;
}

// ─────────────────────────────────────────────────────────────
// CF D1 HTTP client
// ─────────────────────────────────────────────────────────────
async function d1Exec(sql: string, params: unknown[][]): Promise<unknown> {
  const accountId = process.env.CF_ACCOUNT_ID;
  const dbId = process.env.CF_D1_DATABASE_ID;
  const token = process.env.CF_API_TOKEN;
  if (!accountId || !dbId || !token) {
    throw new Error("CF_ACCOUNT_ID / CF_D1_DATABASE_ID / CF_API_TOKEN must be set in env");
  }
  const url = `https://api.cloudflare.com/client/v4/accounts/${accountId}/d1/database/${dbId}/query`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ sql, params: params.flat() }),
  });
  if (!res.ok) {
    throw new Error(`D1 HTTP ${res.status}: ${await res.text()}`);
  }
  const data = await res.json() as { success: boolean; errors?: unknown[] };
  if (!data.success) {
    throw new Error(`D1 query failed: ${JSON.stringify(data.errors).slice(0, 500)}`);
  }
  return data;
}

// ─────────────────────────────────────────────────────────────
// Row mappers (keep in sync with scraper/src/consumer.ts)
// ─────────────────────────────────────────────────────────────
type Rec = Record<string, unknown>;

function getStr(r: Rec, ...keys: string[]): string | null {
  for (const k of keys) {
    const v = r[k];
    if (v !== undefined && v !== null && String(v).trim() !== "") return String(v);
  }
  return null;
}
function getNum(r: Rec, ...keys: string[]): number | null {
  for (const k of keys) {
    const v = r[k];
    if (typeof v === "number") return v;
    if (typeof v === "string" && v.trim() !== "" && !Number.isNaN(Number(v))) return Number(v);
  }
  return null;
}
const toCents = (x: number | null) => x === null ? null : Math.round(x * 100);

function mapStore(r: Rec): (string | number | null)[] | null {
  const id = getStr(r, "id", "storeId", "shopId");
  const name = getStr(r, "name", "storeName", "shopName");
  if (!id || !name) return null;
  return [id, name, getStr(r, "address"), getStr(r, "phone", "mobile"), getStr(r, "topPayment"), JSON.stringify(r)];
}
function mapEmployee(r: Rec): (string | number | null)[] | null {
  const id = getStr(r, "id", "employeeId");
  const name = getStr(r, "name", "employeeName");
  if (!id || !name) return null;
  return [
    id, name,
    getStr(r, "mobile", "phone"), getStr(r, "role"),
    getStr(r, "homeStoreId", "storeId"),
    toCents(getNum(r, "monthlyBase", "baseSalary")),
    (() => { const x = getNum(r, "commissionRate"); return x === null ? null : Math.round(x * 10000); })(),
    getNum(r, "monthlyBase") !== null ? 1 : 0,
    getStr(r, "status") ?? "active",
    JSON.stringify(r),
  ];
}
function mapMember(r: Rec): (string | number | null)[] | null {
  const id = getStr(r, "id", "memberId");
  if (!id) return null;
  return [
    id,
    getStr(r, "name"), getStr(r, "mobile", "phone"),
    getStr(r, "homeStoreId", "storeId"), getStr(r, "gender"), getStr(r, "birthday"),
    toCents(getNum(r, "balance", "moneyMealBalance")) ?? 0,
    getNum(r, "consumeCount") ?? 0,
    getStr(r, "lastVisit", "lastConsumeTime"),
    getStr(r, "status") ?? "active",
    JSON.stringify(r),
  ];
}
function mapOrder(r: Rec): (string | number | null)[] | null {
  const orderSn = getStr(r, "orderSn", "id", "orderId");
  if (!orderSn) return null;
  const typeRaw = getStr(r, "type", "orderType") ?? "consume";
  const amount = getNum(r, "paymentAmount", "amount") ?? 0;
  return [
    orderSn, typeRaw,
    getStr(r, "storeId", "shopId") ?? "",
    getStr(r, "memberId"),
    getStr(r, "serviceEmployeeId", "employeeId", "createBy"),
    Math.round(amount * 100),
    getStr(r, "paymentMethod", "topPayment"),
    r["paymentItem"] ? JSON.stringify(r["paymentItem"]) : null,
    typeRaw.toLowerCase().includes("refund") || amount < 0 ? 1 : 0,
    getStr(r, "refundRefSn"),
    getStr(r, "createTime", "orderDate") ?? "",
    JSON.stringify(r),
  ];
}

const SQL: Record<Args["table"], { cols: string; placeholders: string; onConflict: string }> = {
  stores: {
    cols: "id, tenant_id, name, address, phone, top_payment, raw_json",
    placeholders: "(?, 'default', ?, ?, ?, ?, ?)",
    onConflict: "ON CONFLICT(id) DO UPDATE SET name=excluded.name, address=excluded.address, phone=excluded.phone, top_payment=excluded.top_payment, raw_json=excluded.raw_json",
  },
  employees: {
    cols: "id, tenant_id, name, mobile, role, home_store_id, monthly_base_cents, commission_rate_bp, has_salary, status, raw_json",
    placeholders: "(?, 'default', ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    onConflict: "ON CONFLICT(id) DO UPDATE SET name=excluded.name, mobile=excluded.mobile, role=excluded.role, home_store_id=excluded.home_store_id, monthly_base_cents=excluded.monthly_base_cents, commission_rate_bp=excluded.commission_rate_bp, has_salary=excluded.has_salary, status=excluded.status, raw_json=excluded.raw_json",
  },
  members: {
    cols: "id, tenant_id, name, mobile, home_store_id, gender, birthday, balance_cents, consume_count, last_visit, status, raw_json",
    placeholders: "(?, 'default', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    onConflict: "ON CONFLICT(id) DO UPDATE SET name=excluded.name, mobile=excluded.mobile, home_store_id=excluded.home_store_id, gender=excluded.gender, birthday=excluded.birthday, balance_cents=excluded.balance_cents, consume_count=excluded.consume_count, last_visit=excluded.last_visit, status=excluded.status, raw_json=excluded.raw_json",
  },
  orders: {
    cols: "order_sn, tenant_id, type, store_id, member_id, employee_id, amount_cents, payment_method, items_json, is_refund, refund_ref_sn, create_time, raw_json",
    placeholders: "(?, 'default', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    onConflict: "ON CONFLICT(order_sn) DO UPDATE SET amount_cents=excluded.amount_cents, payment_method=excluded.payment_method, items_json=excluded.items_json, is_refund=excluded.is_refund, raw_json=excluded.raw_json",
  },
};

// ─────────────────────────────────────────────────────────────
// Main
// ─────────────────────────────────────────────────────────────
async function main() {
  const args = parseArgs(process.argv);
  const mapper = ({ stores: mapStore, employees: mapEmployee, members: mapMember, orders: mapOrder } as const)[args.table];
  const sqlMeta = SQL[args.table];

  console.error(`[seed] file=${args.file} table=${args.table} batch=${args.batch} dry=${args.dry}`);

  const rl = createInterface({ input: createReadStream(args.file, { encoding: "utf8" }), crlfDelay: Infinity });
  let total = 0, ok = 0, skipped = 0;
  let buf: (string | number | null)[][] = [];

  const flush = async () => {
    if (buf.length === 0) return;
    const values = Array(buf.length).fill(sqlMeta.placeholders).join(",");
    const sql = `INSERT INTO ${args.table} (${sqlMeta.cols}) VALUES ${values} ${sqlMeta.onConflict}`;
    if (!args.dry) await d1Exec(sql, buf);
    if (args.verbose) console.error(`[seed] +${buf.length}  (total ok: ${ok + buf.length})`);
    ok += buf.length;
    buf = [];
  };

  for await (const line of rl) {
    if (!line.trim()) continue;
    total += 1;
    try {
      const row = mapper(JSON.parse(line));
      if (!row) { skipped += 1; continue; }
      buf.push(row);
      if (buf.length >= args.batch) await flush();
    } catch (err) {
      skipped += 1;
      if (args.verbose) console.error(`[seed] skip line ${total}: ${(err as Error).message}`);
    }
  }
  await flush();

  console.error(`\n[seed] done. total=${total} ok=${ok} skipped=${skipped}`);
}

main().catch((e) => {
  console.error("[seed] fatal:", e);
  process.exit(1);
});
