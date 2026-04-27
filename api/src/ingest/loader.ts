import type { Env } from "../types";
import type { AnyRow } from "./types";

const CHUNK = 10;
// NOTE: reduced from 50 to 10 during first-deploy drain (2026-04-24) —
// 50-row batches were hitting D1 CPU limits for txn_orders specifically
// (large row size + 9 indexes + FK cascades). 10-row batches still within
// D1 request budget with margin. Revisit post-launch once all indexes and
// load patterns are measured. Safe to raise back to 50 once ingest is not
// the critical path (nightly top-ups are tiny compared to historical drain).

function toInt(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") return Number.isFinite(v) ? Math.trunc(v) : null;
  const n = Number(String(v));
  return Number.isFinite(n) ? Math.trunc(n) : null;
}

function toStr(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  return typeof v === "string" ? v : String(v);
}

async function runBatch(
  db: D1Database,
  prep: D1PreparedStatement,
  rows: AnyRow[],
  binder: (r: AnyRow) => unknown[]
): Promise<number> {
  let written = 0;
  for (let i = 0; i < rows.length; i += CHUNK) {
    const slice = rows.slice(i, i + CHUNK);
    const stmts = slice.map((r) => prep.bind(...binder(r)));
    await db.batch(stmts);
    written += slice.length;
  }
  return written;
}

export async function loadEmployees(env: Env, rows: AnyRow[]): Promise<number> {
  const prep = env.DB.prepare(
    "INSERT OR REPLACE INTO emp_employees " +
      "(id, legacy_id, legacy_name_raw, display_name, name_normalized, " +
      " phone_e164, post, nationality, home_store_id, hire_date, " +
      " status, has_login, needs_review) " +
      "VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)"
  );
  return runBatch(env.DB, prep, rows, (r) => [
    toStr(r.id),
    toStr(r.legacy_id),
    toStr(r.legacy_name_raw),
    toStr(r.display_name),
    toStr(r.name_normalized),
    toStr(r.phone_e164),
    toStr(r.post),
    toStr(r.nationality),
    toStr(r.home_store_id),
    toStr(r.hire_date),
    toStr(r.status) ?? "active",
    toInt(r.has_login) ?? 0,
    toInt(r.needs_review) ?? 0
  ]);
}

export async function loadCustomers(env: Env, rows: AnyRow[]): Promise<number> {
  const prep = env.DB.prepare(
    "INSERT OR REPLACE INTO cst_customers " +
      "(id, legacy_id, full_name, phone_e164, phone_hash, gender, " +
      " birthday, home_store_id, last_visit_at, consume_count, status, needs_review) " +
      "VALUES (?,?,?,?,?,?,?,?,?,?,?,?)"
  );
  return runBatch(env.DB, prep, rows, (r) => [
    toStr(r.id),
    toStr(r.legacy_id),
    toStr(r.full_name),
    toStr(r.phone_e164),
    toStr(r.phone_hash),
    toStr(r.gender),
    toStr(r.birthday),
    toStr(r.home_store_id),
    toStr(r.last_visit_at),
    toInt(r.consume_count) ?? 0,
    toStr(r.status) ?? "active",
    toInt(r.needs_review) ?? 0
  ]);
}

export async function loadOrders(env: Env, rows: AnyRow[]): Promise<number> {
  const prep = env.DB.prepare(
    "INSERT OR REPLACE INTO txn_orders " +
      "(id, legacy_id, order_sn, entity_id, store_id, customer_id, cashier_id, operator_id, " +
      " legacy_operator_name, stylist_ids_json, kind, transaction_at, " +
      " gross_cents, net_cents, is_refund, payment_method_id, source, remarks) " +
      "VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)"
  );
  return runBatch(env.DB, prep, rows, (r) => {
    const gross = toInt(r.gross_cents) ?? 0;
    return [
      toStr(r.id),
      toStr(r.legacy_id),
      toStr(r.order_sn),
      toStr(r.entity_id),
      toStr(r.store_id),
      toStr(r.customer_id),
      toStr(r.cashier_id),
      toStr(r.operator_id),
      toStr(r.legacy_operator_name),
      toStr(r.stylist_ids_json),
      toStr(r.kind),
      toStr(r.transaction_at),
      gross,
      toInt(r.net_cents) ?? gross,
      toInt(r.is_refund) ?? 0,
      toStr(r.payment_method_id),
      toStr(r.source) ?? "mrrj",
      toStr(r.remarks)
    ];
  });
}
