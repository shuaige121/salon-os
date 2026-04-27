/**
 * Queue consumer — one batch at a time.
 *
 * Each message = 1 endpoint × 1 store × 1 day.
 * Flow: auth → paginate fetch → stream JSONL to R2 → upsert to D1 → log.
 *
 * Retry: CF Queue auto-retries on throw. After max_retries (configured in
 * wrangler.toml) → dead_letter_queue `salon-scrape-dlq`.
 */

import type { Env, ScrapeJob, MrrjRecord } from "./types";
import { getAuth, fetchEndpoint } from "./mrrj";

export async function queue(batch: MessageBatch<ScrapeJob>, env: Env): Promise<void> {
  const auth = await getAuth(env);

  for (const msg of batch.messages) {
    const job = msg.body;
    const startedAt = new Date().toISOString();
    let totalRecords = 0;
    let bytesWritten = 0;
    let r2Key = "";

    try {
      // R2 key: yyyy-mm-dd/<endpoint>/<storeId>.<page>.jsonl
      // We stream each page as its own line-delimited JSON file (simpler than
      // building a single multi-page file in worker memory).
      const baseKey = `${job.date}/${job.endpoint}/${job.storeId || "_all"}`;

      let pageIdx = 0;
      for await (const page of fetchEndpoint(env, auth, {
        endpoint: job.endpoint,
        storeId: job.storeId,
        date: job.date,
        full: job.full,
      })) {
        pageIdx += 1;
        const jsonl = page.records.map((r) => JSON.stringify(r)).join("\n") + "\n";
        const pageKey = `${baseKey}.${String(pageIdx).padStart(4, "0")}.jsonl`;
        r2Key = pageKey; // last page's key, just for log
        await env.BACKUPS.put(pageKey, jsonl, {
          httpMetadata: { contentType: "application/x-ndjson" },
          customMetadata: {
            runId: job.runId,
            endpoint: job.endpoint,
            storeId: job.storeId,
            date: job.date,
            page: String(pageIdx),
            total: String(page.total),
          },
        });
        bytesWritten += jsonl.length;
        totalRecords += page.records.length;

        await upsertToD1(env, job, page.records);
      }

      await logOk(env, job, startedAt, totalRecords, bytesWritten, r2Key);
      msg.ack();
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
      await logFailure(env, job, startedAt, errMsg);
      // rethrow to let CF Queue retry (or DLQ after max_retries)
      throw err;
    }
  }
}

// ─────────────────────────────────────────────────────────────
// D1 upsert — dispatch by endpoint
// ─────────────────────────────────────────────────────────────
async function upsertToD1(env: Env, job: ScrapeJob, records: MrrjRecord[]): Promise<void> {
  if (records.length === 0) return;

  // Field-mapping is TODO until we see real cURL response shape.
  // For now we only guarantee raw_json capture; concrete columns
  // populated lazily as we learn the shape.
  switch (job.endpoint) {
    case "stores":     return upsertStores(env, records);
    case "employees":  return upsertEmployees(env, records);
    case "members":    return upsertMembers(env, records);
    case "orders":     return upsertOrders(env, records);
    default:
      // Unhandled endpoint — keep the raw JSONL in R2 as single source
      // of truth until schema mapping is implemented. No-op for D1.
      return;
  }
}

function getStr(r: MrrjRecord, ...keys: string[]): string | null {
  for (const k of keys) {
    const v = r[k];
    if (v !== undefined && v !== null && String(v).trim() !== "") return String(v);
  }
  return null;
}

function getNum(r: MrrjRecord, ...keys: string[]): number | null {
  for (const k of keys) {
    const v = r[k];
    if (typeof v === "number") return v;
    if (typeof v === "string" && v.trim() !== "" && !Number.isNaN(Number(v))) return Number(v);
  }
  return null;
}

function toCents(dollars: number | null): number | null {
  if (dollars === null) return null;
  // SQLite INTEGER is 64-bit; round to avoid float crud
  return Math.round(dollars * 100);
}

async function upsertStores(env: Env, records: MrrjRecord[]): Promise<void> {
  const stmts = records.map((r) => {
    const id = getStr(r, "id", "storeId", "shopId") ?? "";
    const name = getStr(r, "name", "storeName", "shopName") ?? "";
    if (!id || !name) return null;
    return env.DB
      .prepare(
        `INSERT INTO stores (id, tenant_id, name, address, phone, top_payment, raw_json, updated_at)
         VALUES (?, 'default', ?, ?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ','now'))
         ON CONFLICT(id) DO UPDATE SET
           name = excluded.name,
           address = excluded.address,
           phone = excluded.phone,
           top_payment = excluded.top_payment,
           raw_json = excluded.raw_json,
           updated_at = excluded.updated_at`,
      )
      .bind(
        id,
        name,
        getStr(r, "address", "shopAddress"),
        getStr(r, "phone", "mobile"),
        getStr(r, "topPayment"),
        JSON.stringify(r),
      );
  }).filter((s): s is D1PreparedStatement => s !== null);

  if (stmts.length) await env.DB.batch(stmts);
}

async function upsertEmployees(env: Env, records: MrrjRecord[]): Promise<void> {
  const stmts = records.map((r) => {
    const id = getStr(r, "id", "employeeId", "staffId") ?? "";
    const name = getStr(r, "name", "employeeName", "realName") ?? "";
    if (!id || !name) return null;
    return env.DB
      .prepare(
        `INSERT INTO employees (id, tenant_id, name, mobile, role, home_store_id,
                                 monthly_base_cents, commission_rate_bp, has_salary,
                                 status, raw_json, updated_at)
         VALUES (?, 'default', ?, ?, ?, ?, ?, ?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ','now'))
         ON CONFLICT(id) DO UPDATE SET
           name = excluded.name,
           mobile = excluded.mobile,
           role = excluded.role,
           home_store_id = excluded.home_store_id,
           monthly_base_cents = excluded.monthly_base_cents,
           commission_rate_bp = excluded.commission_rate_bp,
           has_salary = excluded.has_salary,
           status = excluded.status,
           raw_json = excluded.raw_json,
           updated_at = excluded.updated_at`,
      )
      .bind(
        id,
        name,
        getStr(r, "mobile", "phone"),
        getStr(r, "role", "position"),
        getStr(r, "homeStoreId", "storeId"),
        toCents(getNum(r, "monthlyBase", "baseSalary")),
        (() => {
          const rate = getNum(r, "commissionRate");
          return rate === null ? null : Math.round(rate * 10000); // 0.06 → 600 bp
        })(),
        getNum(r, "monthlyBase", "baseSalary") !== null ? 1 : 0,
        getStr(r, "status") ?? "active",
        JSON.stringify(r),
      );
  }).filter((s): s is D1PreparedStatement => s !== null);

  if (stmts.length) await env.DB.batch(stmts);
}

async function upsertMembers(env: Env, records: MrrjRecord[]): Promise<void> {
  const stmts = records.map((r) => {
    const id = getStr(r, "id", "memberId") ?? "";
    if (!id) return null;
    return env.DB
      .prepare(
        `INSERT INTO members (id, tenant_id, name, mobile, home_store_id, gender,
                              birthday, balance_cents, consume_count, last_visit, status, raw_json, updated_at)
         VALUES (?, 'default', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ','now'))
         ON CONFLICT(id) DO UPDATE SET
           name = excluded.name,
           mobile = excluded.mobile,
           home_store_id = excluded.home_store_id,
           gender = excluded.gender,
           birthday = excluded.birthday,
           balance_cents = excluded.balance_cents,
           consume_count = excluded.consume_count,
           last_visit = excluded.last_visit,
           status = excluded.status,
           raw_json = excluded.raw_json,
           updated_at = excluded.updated_at`,
      )
      .bind(
        id,
        getStr(r, "name", "memberName"),
        getStr(r, "mobile", "phone"),
        getStr(r, "homeStoreId", "storeId"),
        getStr(r, "gender"),
        getStr(r, "birthday"),
        toCents(getNum(r, "balance", "moneyMealBalance")) ?? 0,
        getNum(r, "consumeCount") ?? 0,
        getStr(r, "lastVisit", "lastConsumeTime"),
        getStr(r, "status") ?? "active",
        JSON.stringify(r),
      );
  }).filter((s): s is D1PreparedStatement => s !== null);

  if (stmts.length) await env.DB.batch(stmts);
}

async function upsertOrders(env: Env, records: MrrjRecord[]): Promise<void> {
  const stmts = records.map((r) => {
    const orderSn = getStr(r, "orderSn", "id", "orderId") ?? "";
    if (!orderSn) return null;
    const typeRaw = getStr(r, "type", "orderType") ?? "consume";
    const amount = getNum(r, "paymentAmount", "amount") ?? 0;
    const isRefund = typeRaw.toLowerCase().includes("refund") || amount < 0 ? 1 : 0;
    return env.DB
      .prepare(
        `INSERT INTO orders (order_sn, tenant_id, type, store_id, member_id, employee_id,
                             amount_cents, payment_method, items_json, is_refund, refund_ref_sn,
                             create_time, raw_json)
         VALUES (?, 'default', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(order_sn) DO UPDATE SET
           amount_cents = excluded.amount_cents,
           payment_method = excluded.payment_method,
           items_json = excluded.items_json,
           is_refund = excluded.is_refund,
           raw_json = excluded.raw_json`,
      )
      .bind(
        orderSn,
        typeRaw,
        getStr(r, "storeId", "shopId") ?? "",
        getStr(r, "memberId"),
        getStr(r, "serviceEmployeeId", "employeeId", "createBy"),
        Math.round(amount * 100),
        getStr(r, "paymentMethod", "topPayment"),
        r["paymentItem"] ? JSON.stringify(r["paymentItem"]) : null,
        isRefund,
        getStr(r, "refundRefSn", "originalOrderSn"),
        getStr(r, "createTime", "orderDate") ?? "",
        JSON.stringify(r),
      );
  }).filter((s): s is D1PreparedStatement => s !== null);

  if (stmts.length) await env.DB.batch(stmts);
}

// ─────────────────────────────────────────────────────────────
// scrape_log helpers
// ─────────────────────────────────────────────────────────────
async function logOk(
  env: Env,
  job: ScrapeJob,
  startedAt: string,
  records: number,
  bytes: number,
  r2Key: string,
): Promise<void> {
  await env.DB
    .prepare(
      `INSERT INTO scrape_log (run_id, endpoint, store_id, target_date, status,
                               record_count, bytes_written, r2_key, started_at, finished_at)
       VALUES (?, ?, ?, ?, 'ok', ?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ','now'))`,
    )
    .bind(job.runId, job.endpoint, job.storeId || null, job.date, records, bytes, r2Key, startedAt)
    .run();
}

async function logFailure(env: Env, job: ScrapeJob, startedAt: string, err: string): Promise<void> {
  await env.DB
    .prepare(
      `INSERT INTO scrape_log (run_id, endpoint, store_id, target_date, status,
                               error, started_at, finished_at)
       VALUES (?, ?, ?, ?, 'failed', ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ','now'))`,
    )
    .bind(job.runId, job.endpoint, job.storeId || null, job.date, err.slice(0, 2000), startedAt)
    .run();
}
