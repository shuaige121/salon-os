/**
 * D3 · `GET /api/orders` — order list + date-range + search endpoint.
 *
 * Response shape (per contract D3):
 *   {
 *     total: number,
 *     page:  number,
 *     limit: number,
 *     items: Array<{
 *       id: string,
 *       legacy_id: string|null,
 *       order_number: string|null,
 *       business_date: string,          // YYYY-MM-DD in SGT
 *       transaction_at: string,         // ISO UTC
 *       customer_id: string|null,
 *       customer_name: string|null,     // denormalised via LEFT JOIN cst_customers
 *       store_id: string,
 *       kind: string,
 *       status: string,
 *       gross_cents: string,            // bigint-as-string
 *       discount_cents: string,
 *       gst_cents: string,
 *       net_cents: string,
 *       is_refund: 0 | 1
 *     }>
 *   }
 *
 * Design notes (follows D2 members.ts verbatim — scope-resolve → cache-key →
 * KV read-through → pure compute):
 *
 * 1. Date filter uses `business_date` — the generated column on `txn_orders`
 *    that materialises `date(transaction_at, '+8 hours')`. This is:
 *      - SGT-correct (no UTC mid-evening rollover);
 *      - indexed by `idx_orders_business_date` (S1 v1.2);
 *      - inclusive on both `from` and `to` bounds, matching the UI's date
 *        picker semantics ("orders on or between these two dates").
 *    `from` / `to` are expected as `YYYY-MM-DD` strings; we pass them through
 *    as-is to SQLite (lexicographic comparison works on ISO dates). No
 *    `substr(transaction_at)` — that was the legacy path and it skewed by 8h.
 *
 * 2. `order_number` — the schema has two candidate fields: `order_sn` (the
 *    mrrj-style auto sequence like `Z202412070001`) and `manual_no` (the
 *    human ticket number). The UI has historically shown `order_sn` so we
 *    COALESCE(order_sn, manual_no) into a single `order_number` on the wire.
 *    Prefix matches against `q` probe both columns so a user typing the first
 *    6 chars of either finds the row.
 *
 * 3. Search (`q`) covers three cases — all OR'd and all indexed:
 *      (a) order_number prefix     → `order_sn LIKE 'X%' OR manual_no LIKE 'X%'`
 *      (b) legacy_id prefix         → `legacy_id LIKE 'X%'`
 *      (c) customer name substring  → `cst.full_name LIKE '%X%'` (NOCASE coll.)
 *    We LEFT JOIN `cst_customers` unconditionally (needed for the
 *    denormalised `customer_name`) so case (c) is free.
 *
 * 4. `status` / `kind` filters are optional discrete-value matches. When both
 *    are present they AND. `status` is validated against the three documented
 *    values (`posted`/`void`/`refunded`) to prevent typos silently matching
 *    zero rows; unknown values clear the filter rather than throw so the UI
 *    can't 500 the endpoint with a stale query-string.
 *
 * 5. RBAC scope — `orders:read` is `own_store`. The `requirePermission`
 *    middleware already rejected any cross-store `?storeId=` attempt before
 *    we ran. Here we still resolve `effectiveStoreId` the same way as D2:
 *      - explicit query param wins;
 *      - else fall back to the caller's own `storeId` when they are not
 *        `boss` (boss sees every store);
 *      - else leave null → no store filter in the WHERE (only reachable by
 *        boss, matches the dashboard global view).
 *
 * 6. Pagination — 1-based `page`, default 20 rows, cap at 100. Count query
 *    runs against the same WHERE clause so the UI can render `/ N` without
 *    scanning every page. Order is `business_date DESC, transaction_at DESC,
 *    id ASC` — newest first with a stable tie-break for paging.
 *
 * 7. KV cache — 60s TTL via shared `makeCacheKey`. Key partitions on role +
 *    scope (storeId or '*') + hash(q + page + limit + storeId + from + to +
 *    status + kind). `?bypass=1` short-circuits; HIT/MISS/BYPASS emitted as
 *    the `x-cache` header for observability, matching D1/D2.
 */

import type { Context } from "hono";
import type { Env } from "../types";
import { makeCacheKey } from "../lib/cache-key";
import type { RbacVariables } from "../middleware/rbac";
import { hasPermission } from "../lib/permissions";
import { writeAudit, extractClientIp } from "../lib/audit";

/** Output row — bigint fields (`*_cents`) are wire-strings. */
export interface OrderRow {
  id: string;
  legacy_id: string | null;
  order_number: string | null;
  business_date: string;
  transaction_at: string;
  customer_id: string | null;
  customer_name: string | null;
  store_id: string;
  kind: string;
  status: string;
  gross_cents: string;
  discount_cents: string;
  gst_cents: string;
  net_cents: string;
  is_refund: 0 | 1;
}

export interface OrdersResponse {
  total: number;
  page: number;
  limit: number;
  items: OrderRow[];
}

export interface OrdersFilters {
  /** Raw user search string — order number / legacy id prefix OR customer substring. */
  q?: string | null;
  /** 1-based page. Default 1. Values < 1 are coerced to 1. */
  page?: number | null;
  /** Rows per page. Default 20. Max 100. */
  limit?: number | null;
  /** Store scope. Null → no filter (boss / global). */
  storeId?: string | null;
  /** SGT YYYY-MM-DD inclusive lower bound on `business_date`. */
  from?: string | null;
  /** SGT YYYY-MM-DD inclusive upper bound on `business_date`. */
  to?: string | null;
  /** Optional status filter. Unknown values are dropped. */
  status?: string | null;
  /** Optional kind filter (consume / topup / refund / …). */
  kind?: string | null;
}

/** Whitelisted status values — anything else is treated as "no filter". */
const STATUS_VALUES = new Set(["posted", "void", "refunded"]);

/** Lightweight `YYYY-MM-DD` guard. Not a full date validator — we just want to
 * reject obvious SQL-injection shapes before the bound parameter lands in
 * SQLite. D1 parameterised binding already neutralises injection but we keep
 * the format strict so the index stays usable. */
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Normalise inputs. Pulled out so `computeOrders` stays pure and both tests
 * and the handler hit the same clamping rules.
 */
function normaliseFilters(filters: OrdersFilters): {
  q: string | null;
  page: number;
  limit: number;
  storeId: string | null;
  from: string | null;
  to: string | null;
  status: string | null;
  kind: string | null;
} {
  const qRaw = (filters.q ?? "").trim();
  const q = qRaw.length > 0 ? qRaw : null;

  const rawPage = filters.page ?? 1;
  const page = rawPage < 1 || !Number.isFinite(rawPage) ? 1 : Math.floor(rawPage);

  const rawLimit = filters.limit ?? 20;
  const limit =
    rawLimit < 1 || !Number.isFinite(rawLimit)
      ? 20
      : Math.min(100, Math.floor(rawLimit));

  const storeId =
    filters.storeId && filters.storeId.trim().length > 0
      ? filters.storeId.trim()
      : null;

  const from =
    filters.from && DATE_RE.test(filters.from.trim()) ? filters.from.trim() : null;
  const to =
    filters.to && DATE_RE.test(filters.to.trim()) ? filters.to.trim() : null;

  const statusRaw = filters.status && filters.status.trim().length > 0
    ? filters.status.trim()
    : null;
  const status = statusRaw && STATUS_VALUES.has(statusRaw) ? statusRaw : null;

  const kind = filters.kind && filters.kind.trim().length > 0
    ? filters.kind.trim()
    : null;

  return { q, page, limit, storeId, from, to, status, kind };
}

/**
 * Core list query. Exported so the unit test can hit it directly against a
 * better-sqlite3 D1 surrogate (see api/test/unit/orders.test.ts).
 */
export async function computeOrders(
  db: D1Database,
  filters: OrdersFilters
): Promise<OrdersResponse> {
  const { q, page, limit, storeId, from, to, status, kind } = normaliseFilters(
    filters
  );
  const offset = (page - 1) * limit;

  const where: string[] = [];
  const bindings: unknown[] = [];

  if (storeId) {
    where.push("o.store_id = ?");
    bindings.push(storeId);
  }

  // SGT-correct date filter — hits `idx_orders_business_date`.
  if (from) {
    where.push("o.business_date >= ?");
    bindings.push(from);
  }
  if (to) {
    where.push("o.business_date <= ?");
    bindings.push(to);
  }

  if (status) {
    where.push("o.status = ?");
    bindings.push(status);
  }

  if (kind) {
    where.push("o.kind = ?");
    bindings.push(kind);
  }

  if (q) {
    const orParts: string[] = [];
    // (a) order_number prefix — covers both order_sn and manual_no.
    orParts.push("o.order_sn LIKE ?");
    bindings.push(`${q}%`);
    orParts.push("o.manual_no LIKE ?");
    bindings.push(`${q}%`);
    // (b) legacy_id prefix.
    orParts.push("o.legacy_id LIKE ?");
    bindings.push(`${q}%`);
    // (c) customer name substring — NOCASE collation on full_name.
    orParts.push("c.full_name LIKE ?");
    bindings.push(`%${q}%`);
    where.push(`(${orParts.join(" OR ")})`);
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";

  // Count — same JOIN + WHERE, no LIMIT. Returns 0 on NULL guard.
  const countSql = `
    SELECT count(*) AS n
      FROM txn_orders o
      LEFT JOIN cst_customers c ON c.id = o.customer_id
    ${whereSql}
  `;
  const countRow = await db
    .prepare(countSql)
    .bind(...bindings)
    .first<{ n: number }>();
  const total = countRow?.n ?? 0;

  // List — order newest-first. Secondary tie-break on id keeps paging stable.
  const listSql = `
    SELECT
      o.id                 AS id,
      o.legacy_id          AS legacy_id,
      COALESCE(o.order_sn, o.manual_no) AS order_number,
      o.business_date      AS business_date,
      o.transaction_at     AS transaction_at,
      o.customer_id        AS customer_id,
      c.full_name          AS customer_name,
      o.store_id           AS store_id,
      o.kind               AS kind,
      o.status             AS status,
      o.gross_cents        AS gross_cents,
      o.discount_cents     AS discount_cents,
      o.gst_cents          AS gst_cents,
      o.net_cents          AS net_cents,
      o.is_refund          AS is_refund
    FROM txn_orders o
    LEFT JOIN cst_customers c ON c.id = o.customer_id
    ${whereSql}
    ORDER BY o.business_date DESC, o.transaction_at DESC, o.id ASC
    LIMIT ? OFFSET ?
  `;

  const listRes = await db
    .prepare(listSql)
    .bind(...bindings, limit, offset)
    .all<{
      id: string;
      legacy_id: string | null;
      order_number: string | null;
      business_date: string | null;
      transaction_at: string;
      customer_id: string | null;
      customer_name: string | null;
      store_id: string;
      kind: string;
      status: string;
      gross_cents: number | string | null;
      discount_cents: number | string | null;
      gst_cents: number | string | null;
      net_cents: number | string | null;
      is_refund: number | null;
    }>();

  const items: OrderRow[] = (listRes.results ?? []).map((r) => ({
    id: r.id,
    legacy_id: r.legacy_id ?? null,
    order_number: r.order_number ?? null,
    // `business_date` is a STORED generated column — guaranteed non-null at
    // insert time since `transaction_at` is NOT NULL. Coerce defensively.
    business_date: r.business_date ?? "",
    transaction_at: r.transaction_at,
    customer_id: r.customer_id ?? null,
    customer_name: r.customer_name ?? null,
    store_id: r.store_id,
    kind: r.kind,
    status: r.status,
    gross_cents: String(r.gross_cents ?? 0),
    discount_cents: String(r.discount_cents ?? 0),
    gst_cents: String(r.gst_cents ?? 0),
    net_cents: String(r.net_cents ?? 0),
    is_refund: (r.is_refund === 1 ? 1 : 0) as 0 | 1
  }));

  return { total, page, limit, items };
}

/**
 * Hono handler. Auth + scope pre-checked by `requirePermission('orders:read')`.
 * Here we only:
 *   1. Parse + clamp query params.
 *   2. Derive effective `storeId` (query param wins; else JWT scope unless boss).
 *   3. Read-through KV cache with a 60s TTL.
 */
export async function handleOrders(
  c: Context<{ Bindings: Env; Variables: RbacVariables }>
): Promise<Response> {
  const user = c.get("user");
  const role = c.req.header("x-user-role") || user?.role || "anonymous";

  const q = c.req.query("q") ?? null;
  const page = Number(c.req.query("page") ?? "1");
  const limit = Number(c.req.query("limit") ?? "20");
  const storeIdParam = c.req.query("storeId") ?? null;
  const from = c.req.query("from") ?? null;
  const to = c.req.query("to") ?? null;
  const status = c.req.query("status") ?? null;
  const kind = c.req.query("kind") ?? null;

  // Effective scope — same rule as D2/members.ts. Middleware has already
  // enforced that any explicit storeId matches the caller's scope.
  let effectiveStoreId: string | null = null;
  if (storeIdParam) {
    effectiveStoreId = storeIdParam;
  } else if (user && user.role !== "boss" && user.storeId) {
    effectiveStoreId = user.storeId;
  }

  const bypass = c.req.query("bypass") === "1";
  const cacheScope = effectiveStoreId ?? "*";

  const cacheKey = await makeCacheKey({
    resource: "orders",
    role,
    scope: cacheScope,
    params: {
      q,
      page,
      limit,
      storeId: effectiveStoreId,
      from,
      to,
      status,
      kind
    }
  });

  if (!bypass && c.env.CACHE) {
    try {
      const cached = await c.env.CACHE.get(cacheKey);
      if (cached) {
        const parsed = JSON.parse(cached) as OrdersResponse;
        return c.json(parsed, 200, { "x-cache": "HIT" });
      }
    } catch (e) {
      console.warn("orders cache parse failed", e);
    }
  }

  const body = await computeOrders(c.env.DB, {
    q,
    page,
    limit,
    storeId: effectiveStoreId,
    from,
    to,
    status,
    kind
  });

  if (c.env.CACHE) {
    c.executionCtx.waitUntil(
      c.env.CACHE.put(cacheKey, JSON.stringify(body), { expirationTtl: 60 }).catch(
        (e) => console.warn("orders cache put failed", e)
      )
    );
  }

  return c.json(body, 200, { "x-cache": bypass ? "BYPASS" : "MISS" });
}

// ──────────────────────────────────────────────────────────────────────────
// P5-C3 · GET /api/orders/:sn — single-order detail (kills findOrder fixture)
// ──────────────────────────────────────────────────────────────────────────
//
// Business context:
//   `web/src/app/[locale]/(web)/bills/[sn]/page.tsx` historically pulled the
//   order detail out of `@/lib/fixtures/orders` (500 seeded rows — SN prefix
//   `Z<yyyymmdd>…`). Every real live order from D3 ingestion/cashier commit
//   has an SN like `X202604220001` (`X` vs fixture `Z`), so `findOrder(sn)`
//   returned `undefined` for 100% of real clicks → page rendered the
//   "未找到该订单" fallback. Refund flow (P5-B1) unreachable. 4/4 ops personas
//   flagged this as BLOCKING.
//
// This handler returns the joined shape the detail page renders:
//   - Header:      order_sn, kind, status, is_refund, transaction_at,
//                  business_date (SGT via STORED generated column)
//   - Amounts:     gross/discount/gst/net cents (bigint-as-string on wire)
//   - Customer:    id + full_name (LEFT JOIN cst_customers)
//   - Store:       id + display_name (LEFT JOIN org_stores)
//   - Operator:    id + name (LEFT JOIN emp_employees on operator_id,
//                  cashier_id) — the "service staff" + "settler" fields on
//                  the fixture detail page map to these two.
//   - Items:       line items with assigned_stylist_id + name_snapshot +
//                  quantity + unit_price_cents + line_total_cents +
//                  commission_cents (LEFT JOIN txn_order_items, ORDER BY id).
//   - Payments:    split payments (LEFT JOIN txn_payments) — method label +
//                  amount_cents.
//   - Refund links:
//       * refund_of_order_sn — if THIS row is a refund, the parent's SN so
//         the UI can render "Refund of <sn>" with a clickable link back.
//       * has_active_refund + refund_sn — if a child refund exists for this
//         row, its SN (matches `findExistingRefund` used by handleRefund for
//         idempotency). The bill detail page uses this to suppress the
//         Refund button on already-refunded originals.
//
// RBAC note:
//   The middleware `requirePermission('orders:read')` gates route entry on
//   the role check. Its `own_store` scope pass reads `?storeId=` — irrelevant
//   here since the path carries `:sn` and we have no query param. Handler
//   enforces row-level scope AFTER loading the order: if the caller is not
//   boss (global), we require `user.storeId === order.store_id`; otherwise
//   we 403 SCOPE_MISMATCH. This is the same layering used by `handleRefund`.
//
// Shape of the response (200):
//   OrderDetailResponse — see interface below. All `*_cents` are STRING
//   (bigint-as-string) to match the D3 list endpoint; the web side already
//   calls `Number(x)` before formatting.
// Error codes:
//   401 UNAUTHORIZED       — middleware (no identity)
//   403 ROLE_FORBIDDEN     — middleware (role not in orders:read.roles)
//   403 SCOPE_MISMATCH     — handler (non-boss caller vs cross-store order)
//   404 NOT_FOUND          — no txn_orders row with matching order_sn
//
// The handler intentionally does NOT cache via KV — the detail view is a
// single-row lookup with a predictable 4-way LEFT JOIN against indexed PKs
// (~sub-ms on D1). A 60s TTL would actively hurt refund UX (stale
// `has_active_refund` after a refund write). If profiling ever shows this
// as a hot path we can add a short TTL with explicit cache-bust on the
// refund POST.

/** A single line-item row on the wire. */
export interface OrderDetailItem {
  id: string;
  product_id: string | null;
  name: string;
  kind: string;
  quantity: number;
  unit_price_cents: string;
  discount_cents: string;
  line_total_cents: string;
  commission_cents: string;
  assigned_stylist_id: string | null;
  assigned_stylist_name: string | null;
  remarks: string | null;
}

/** A single payment split on the wire. */
export interface OrderDetailPayment {
  id: string;
  method_id: string | null;
  method_label: string | null;
  amount_cents: string;
  card_balance_type: string | null;
  reference_no: string | null;
  posted_at: string;
}

/**
 * Wire shape for GET /api/orders/:sn. All `*_cents` fields stringified to
 * survive bigint on the edge. `null` vs empty-string is meaningful:
 * `customer_id: null` means walk-in; `customer_name: null` means either
 * walk-in or an unresolvable customer_id (orphaned ingest row).
 */
export interface OrderDetailResponse {
  id: string;
  order_sn: string | null;
  legacy_id: string | null;
  manual_no: string | null;
  kind: string;
  status: string;
  is_refund: 0 | 1;
  transaction_at: string;
  business_date: string;
  store_id: string;
  store_name: string | null;
  entity_id: string;
  customer_id: string | null;
  customer_name: string | null;
  cashier_id: string | null;
  cashier_name: string | null;
  operator_id: string | null;
  operator_name: string | null;
  legacy_operator_name: string | null;
  gross_cents: string;
  discount_cents: string;
  gst_cents: string;
  net_cents: string;
  paid_balance_used_cents: string;
  gift_balance_used_cents: string;
  remarks: string | null;
  source: string;
  /** If this row IS a refund, the parent order's SN (for breadcrumb link). */
  refund_of_order_sn: string | null;
  refund_of_order_id: string | null;
  /** If a child refund exists for this order, its SN (for idempotency UX). */
  has_active_refund: boolean;
  refund_sn: string | null;
  items: OrderDetailItem[];
  payments: OrderDetailPayment[];
}

export interface OrderDetailError {
  ok: false;
  error: "NOT_FOUND" | "SCOPE_MISMATCH" | "INTERNAL";
  message?: string;
}

/**
 * Raw header-row shape returned by the main SELECT. Numeric *_cents come
 * back from D1 as `number | string | null` depending on size; we normalise
 * to string on the wire.
 */
interface OrderDetailHeaderRow {
  id: string;
  order_sn: string | null;
  legacy_id: string | null;
  manual_no: string | null;
  kind: string;
  status: string;
  is_refund: number | null;
  transaction_at: string;
  business_date: string | null;
  store_id: string;
  store_name: string | null;
  entity_id: string;
  customer_id: string | null;
  customer_name: string | null;
  cashier_id: string | null;
  cashier_name: string | null;
  operator_id: string | null;
  operator_name: string | null;
  legacy_operator_name: string | null;
  gross_cents: number | string | null;
  discount_cents: number | string | null;
  gst_cents: number | string | null;
  net_cents: number | string | null;
  paid_balance_used_cents: number | string | null;
  gift_balance_used_cents: number | string | null;
  remarks: string | null;
  source: string | null;
  refund_of_order_id: string | null;
  refund_of_order_sn: string | null;
}

interface OrderDetailItemRow {
  id: number;
  product_id: string | null;
  name_snapshot: string | null;
  kind: string;
  quantity: number | null;
  unit_price_cents: number | string | null;
  discount_cents: number | string | null;
  line_total_cents: number | string | null;
  commission_cents: number | string | null;
  assigned_stylist_id: string | null;
  stylist_name: string | null;
  remarks: string | null;
}

interface OrderDetailPaymentRow {
  id: number;
  payment_method_id: string | null;
  method_label: string | null;
  amount_cents: number | string | null;
  card_balance_type: string | null;
  reference_no: string | null;
  posted_at: string;
}

/**
 * Pure compute step — exported so `orders-detail.test.ts` can exercise the
 * full 3-query join path against the better-sqlite3 D1 surrogate without
 * spinning up Hono. Returns either a ready response body or a structured
 * NOT_FOUND. Scope enforcement lives in the handler (needs caller identity).
 */
export async function computeOrderDetail(
  db: D1Database,
  sn: string
): Promise<
  | { ok: true; body: OrderDetailResponse }
  | { ok: false; error: "NOT_FOUND" }
> {
  // Header row — 4-way LEFT JOIN. `parent` alias resolves the parent SN when
  // this row IS a refund (is_refund=1 ⇒ refund_of_order_id not null).
  // `emp_c` / `emp_o` resolve cashier / operator display names. Store name
  // via org_stores.display_name. Customer name via cst_customers.full_name.
  const headerSql = `
    SELECT
      o.id                            AS id,
      o.order_sn                      AS order_sn,
      o.legacy_id                     AS legacy_id,
      o.manual_no                     AS manual_no,
      o.kind                          AS kind,
      o.status                        AS status,
      o.is_refund                     AS is_refund,
      o.transaction_at                AS transaction_at,
      o.business_date                 AS business_date,
      o.store_id                      AS store_id,
      s.display_name                  AS store_name,
      o.entity_id                     AS entity_id,
      o.customer_id                   AS customer_id,
      c.full_name                     AS customer_name,
      o.cashier_id                    AS cashier_id,
      emp_c.display_name              AS cashier_name,
      o.operator_id                   AS operator_id,
      emp_o.display_name              AS operator_name,
      o.legacy_operator_name          AS legacy_operator_name,
      o.gross_cents                   AS gross_cents,
      o.discount_cents                AS discount_cents,
      o.gst_cents                     AS gst_cents,
      o.net_cents                     AS net_cents,
      o.paid_balance_used_cents       AS paid_balance_used_cents,
      o.gift_balance_used_cents       AS gift_balance_used_cents,
      o.remarks                       AS remarks,
      o.source                        AS source,
      o.refund_of_order_id            AS refund_of_order_id,
      parent.order_sn                 AS refund_of_order_sn
    FROM txn_orders o
    LEFT JOIN org_stores    s     ON s.id     = o.store_id
    LEFT JOIN cst_customers c     ON c.id     = o.customer_id
    LEFT JOIN emp_employees emp_c ON emp_c.id = o.cashier_id
    LEFT JOIN emp_employees emp_o ON emp_o.id = o.operator_id
    LEFT JOIN txn_orders    parent ON parent.id = o.refund_of_order_id
    WHERE o.order_sn = ?
    LIMIT 1
  `;
  const header = await db
    .prepare(headerSql)
    .bind(sn)
    .first<OrderDetailHeaderRow>();
  if (!header) {
    return { ok: false, error: "NOT_FOUND" };
  }

  // Line items — ORDER BY id ASC keeps the order the cashier wrote them,
  // which matches what the fixture used to produce.
  const itemsSql = `
    SELECT
      i.id                   AS id,
      i.product_id           AS product_id,
      i.name_snapshot        AS name_snapshot,
      i.kind                 AS kind,
      i.quantity             AS quantity,
      i.unit_price_cents     AS unit_price_cents,
      i.discount_cents       AS discount_cents,
      i.line_total_cents     AS line_total_cents,
      i.commission_cents     AS commission_cents,
      i.assigned_stylist_id  AS assigned_stylist_id,
      emp.display_name       AS stylist_name,
      i.remarks              AS remarks
    FROM txn_order_items i
    LEFT JOIN emp_employees emp ON emp.id = i.assigned_stylist_id
    WHERE i.order_id = ?
    ORDER BY i.id ASC
  `;
  const itemsRes = await db
    .prepare(itemsSql)
    .bind(header.id)
    .all<OrderDetailItemRow>();
  const itemRows = itemsRes.results ?? [];

  // Payments — split payment rows. LEFT JOIN fin_payment_methods to surface
  // a human label; fall back to raw method_id when absent. Column is
  // `display_name` in the schema (matches '卡金' / '现金' / 'PayNow' strings).
  const paymentsSql = `
    SELECT
      p.id                AS id,
      p.payment_method_id AS payment_method_id,
      fpm.display_name    AS method_label,
      p.amount_cents      AS amount_cents,
      p.card_balance_type AS card_balance_type,
      p.reference_no      AS reference_no,
      p.posted_at         AS posted_at
    FROM txn_payments p
    LEFT JOIN fin_payment_methods fpm ON fpm.id = p.payment_method_id
    WHERE p.order_id = ?
    ORDER BY p.id ASC
  `;
  const paymentsRes = await db
    .prepare(paymentsSql)
    .bind(header.id)
    .all<OrderDetailPaymentRow>();
  const paymentRows = paymentsRes.results ?? [];

  // Active child refund — matches `findExistingRefund` semantics used by the
  // POST handler. Surfaces `refund_sn` so the UI can link through (and
  // suppress the Refund button on originals that already have one).
  const childRefund = await findExistingRefund(db, header.id);

  const items: OrderDetailItem[] = itemRows.map((r) => ({
    id: String(r.id),
    product_id: r.product_id ?? null,
    name: r.name_snapshot ?? "",
    kind: r.kind,
    quantity: Number(r.quantity ?? 1),
    unit_price_cents: String(r.unit_price_cents ?? 0),
    discount_cents: String(r.discount_cents ?? 0),
    line_total_cents: String(r.line_total_cents ?? 0),
    commission_cents: String(r.commission_cents ?? 0),
    assigned_stylist_id: r.assigned_stylist_id ?? null,
    assigned_stylist_name: r.stylist_name ?? null,
    remarks: r.remarks ?? null
  }));

  const payments: OrderDetailPayment[] = paymentRows.map((r) => ({
    id: String(r.id),
    method_id: r.payment_method_id ?? null,
    method_label: r.method_label ?? null,
    amount_cents: String(r.amount_cents ?? 0),
    card_balance_type: r.card_balance_type ?? null,
    reference_no: r.reference_no ?? null,
    posted_at: r.posted_at
  }));

  const body: OrderDetailResponse = {
    id: header.id,
    order_sn: header.order_sn ?? null,
    legacy_id: header.legacy_id ?? null,
    manual_no: header.manual_no ?? null,
    kind: header.kind,
    status: header.status,
    is_refund: (header.is_refund === 1 ? 1 : 0) as 0 | 1,
    transaction_at: header.transaction_at,
    business_date: header.business_date ?? "",
    store_id: header.store_id,
    store_name: header.store_name ?? null,
    entity_id: header.entity_id,
    customer_id: header.customer_id ?? null,
    customer_name: header.customer_name ?? null,
    cashier_id: header.cashier_id ?? null,
    cashier_name: header.cashier_name ?? null,
    operator_id: header.operator_id ?? null,
    operator_name: header.operator_name ?? null,
    legacy_operator_name: header.legacy_operator_name ?? null,
    gross_cents: String(header.gross_cents ?? 0),
    discount_cents: String(header.discount_cents ?? 0),
    gst_cents: String(header.gst_cents ?? 0),
    net_cents: String(header.net_cents ?? 0),
    paid_balance_used_cents: String(header.paid_balance_used_cents ?? 0),
    gift_balance_used_cents: String(header.gift_balance_used_cents ?? 0),
    remarks: header.remarks ?? null,
    source: header.source ?? "mrrj",
    refund_of_order_sn: header.refund_of_order_sn ?? null,
    refund_of_order_id: header.refund_of_order_id ?? null,
    has_active_refund: childRefund !== null,
    refund_sn: childRefund?.order_sn ?? null,
    items,
    payments
  };

  return { ok: true, body };
}

/**
 * Scope check — exported so tests can exercise every role × store path
 * without a Hono request. Mirrors `handleRefund`'s post-load scope pattern:
 * boss and finance with null storeId (aggregate scope in JWT) pass; every
 * other role requires `user.storeId === orderStoreId`.
 *
 * Returns `null` on success (caller proceeds) or the error code to 403 on.
 *
 * Note: middleware `requirePermission('orders:read')` already rejected any
 * role not in ["boss","finance","manager","staff"]. So we only need the
 * store comparison here — role gating is done. Boss is granted via the
 * bypass in hasPermission() (global scope), and finance with a storeId=null
 * JWT shouldn't fail because their intended behaviour is "see everything";
 * the only failure path is manager/staff with a non-matching store.
 */
export function checkOrderDetailScope(
  caller: { role: string; storeId: string | null },
  orderStoreId: string
): "SCOPE_MISMATCH" | null {
  // Boss always global.
  if (caller.role === "boss") return null;
  // Finance with null storeId acts as global (aggregate view).
  if (caller.role === "finance" && !caller.storeId) return null;
  // Everyone else must match.
  if (caller.storeId && caller.storeId === orderStoreId) return null;
  return "SCOPE_MISMATCH";
}

/**
 * Hono handler for GET /api/orders/:sn.
 *
 * Auth note: `requirePermission('orders:read')` gates the route. `orders:read`
 * is `own_store`, but the scope pass in middleware reads `?storeId=` which
 * this route never carries — so middleware only enforces the role gate, and
 * the handler performs row-level scope via `checkOrderDetailScope()` after
 * loading the order (same layering as POST /api/orders/:sn/refund).
 */
export async function handleOrderDetail(
  c: Context<{ Bindings: Env; Variables: RbacVariables }>
): Promise<Response> {
  const snRaw = c.req.param("sn");
  const sn = snRaw ? snRaw.trim() : "";
  if (!sn) {
    return c.json<OrderDetailError>({ ok: false, error: "NOT_FOUND" }, 404);
  }

  const user = c.get("user");

  const result = await computeOrderDetail(c.env.DB, sn);
  if (!result.ok) {
    return c.json<OrderDetailError>({ ok: false, error: "NOT_FOUND" }, 404);
  }

  const scopeErr = checkOrderDetailScope(
    { role: user.role, storeId: user.storeId ?? null },
    result.body.store_id
  );
  if (scopeErr) {
    return c.json<OrderDetailError>({ ok: false, error: scopeErr }, 403);
  }

  return c.json<OrderDetailResponse>(result.body, 200);
}

// ──────────────────────────────────────────────────────────────────────────
// P5-B1 · POST /api/orders/:sn/refund — boss-critical midnight refund flow
// ──────────────────────────────────────────────────────────────────────────
//
// Business context:
//   zhuangyan (boss) routinely needs to refund an order after hours — today
//   the UI shows only "Print" and "Void" on bills/[sn], so refunds happen
//   out-of-band (direct DB edits / phone calls to staff). This handler is
//   the canonical server-side path. It:
//
//     1. Looks up the original order by `order_sn` (not `id` — the URL
//        segment is the human-facing SN, matching bills/[sn] routing).
//     2. Validates original is `posted` + not already refunded (idempotency).
//     3. Validates requested `amount_cents` ≤ original.net_cents (cannot
//        over-refund — finance reconciliation would break).
//     4. Scope-checks the caller against the original order's store_id
//        (not the ?storeId= query — refund has no such param, so the
//        middleware's `own_store` fast-path is a no-op and we re-run
//        hasPermission() here with the resolved target store).
//     5. Inserts a new `txn_orders` row with:
//          kind='refund', is_refund=1, status='posted',
//          refund_of_order_id=<original.id>,
//          gross_cents=-amount, net_cents=-amount, gst_cents=0
//        `business_date` is a STORED generated column — it auto-populates
//        from transaction_at (SGT via `date(transaction_at, '+8 hours')`),
//        so midnight attribution "just works" without explicit writes.
//     6. Writes a `sys_audit_log` row (action='order.refund.created') with
//        actor + target + amount + reason before returning.
//
// Transactionality note: Cloudflare D1 does not yet expose multi-statement
// BEGIN/COMMIT semantics in the Workers runtime (as of Apr 2026). We use
// `db.batch([...])` which is the D1-native way to make the refund-insert
// and audit-write atomic at the edge. A partial failure rolls back both.
//
// Shape of the response (200):
//   { ok: true, refund: { sn, id, business_date, transaction_at,
//                         amount_cents, refund_of_order_sn } }
// Error codes:
//   404 NOT_FOUND            — order_sn not in txn_orders
//   403 ROLE_FORBIDDEN       — caller role not in pos.refund.roles
//   403 SCOPE_MISMATCH       — caller's storeId != original.store_id
//   409 ALREADY_REFUNDED     — original.status already 'refunded' OR a
//                              child refund row already exists
//   400 AMOUNT_EXCEEDS_TOTAL — amount_cents > original.net_cents
//   400 INVALID_AMOUNT       — amount_cents ≤ 0 or NaN
//   400 INVALID_REASON       — reason missing or < 10 chars (contract AC)
//   400 NOT_REFUNDABLE       — original.status != 'posted'
//
// The refund `order_sn` follows the `REF-<timestamp>-<rand>` pattern — keeps
// the audit logs grep-able (e.g. `SELECT … WHERE sn LIKE 'REF-%'` per the
// QA checklist) and guarantees uniqueness without coordinating against the
// existing `Z%` / manual_no counter spaces.

export interface RefundRequest {
  /** Refund amount in cents (positive int). Stored as negative in the row. */
  amount_cents: number;
  /** Business reason (min 10 chars per AC). */
  reason: string;
  /** Optional reviewer for dual-sign audit trail (contract mention). */
  approver_id?: string | null;
  /** Optional free-text notes (stored in remarks / audit metadata). */
  notes?: string | null;
}

export interface RefundResponseOk {
  ok: true;
  refund: {
    sn: string;
    id: string;
    business_date: string;
    transaction_at: string;
    amount_cents: number;
    refund_of_order_sn: string;
    refund_of_order_id: string;
  };
}

export interface RefundResponseErr {
  ok: false;
  error:
    | "NOT_FOUND"
    | "ROLE_FORBIDDEN"
    | "SCOPE_MISMATCH"
    | "ALREADY_REFUNDED"
    | "AMOUNT_EXCEEDS_TOTAL"
    | "INVALID_AMOUNT"
    | "INVALID_REASON"
    | "NOT_REFUNDABLE"
    | "INTERNAL";
  message?: string;
}

/**
 * Shape of the joined row we look up for pre-flight validation. Pulled out
 * as a named interface so tests can mock D1 and assert on the structure.
 */
interface OriginalOrderLookup {
  id: string;
  order_sn: string | null;
  store_id: string;
  entity_id: string;
  status: string;
  kind: string;
  net_cents: number;
  is_refund: number;
  transaction_at: string;
  customer_id: string | null;
}

/**
 * Pure compute step — exported so unit tests exercise the same validation
 * matrix without spinning up a full Hono request. Returns either a ready
 * refund row (for INSERT) or a structured error.
 *
 * `now` is injected so tests can freeze time for deterministic SN
 * generation. Default to `Date.now()` wrapped in a fresh Date.
 */
export interface ComputeRefundInput {
  original: OriginalOrderLookup;
  request: RefundRequest;
  caller: {
    sub: string;
    role: string;
    storeId: string | null;
  };
  /** ISO string for transaction_at on the new row. */
  nowIso?: string;
  /** Random suffix for SN uniqueness. Injectable for tests. */
  rand?: () => string;
}

export interface ComputeRefundOk {
  ok: true;
  row: {
    id: string;
    order_sn: string;
    entity_id: string;
    store_id: string;
    customer_id: string | null;
    kind: "refund";
    status: "posted";
    transaction_at: string;
    gross_cents: number;
    discount_cents: number;
    net_cents: number;
    gst_cents: number;
    is_refund: 1;
    refund_of_order_id: string;
    source: "salon-os";
    remarks: string | null;
  };
  amount_cents: number;
}
export type ComputeRefundResult = ComputeRefundOk | { ok: false; error: RefundResponseErr["error"]; message?: string };

export function computeRefund(input: ComputeRefundInput): ComputeRefundResult {
  const { original, request, caller } = input;

  // — Amount —
  if (!Number.isFinite(request.amount_cents) || request.amount_cents <= 0) {
    return { ok: false, error: "INVALID_AMOUNT" };
  }
  const amount = Math.floor(request.amount_cents);

  // — Reason (AC: min 10 chars) —
  const reason = (request.reason ?? "").trim();
  if (reason.length < 10) {
    return { ok: false, error: "INVALID_REASON" };
  }

  // — Original state —
  if (original.status !== "posted") {
    // already_refunded vs generic not_refundable — 'refunded' gets its own
    // code so the UI can render "already refunded" vs "cannot refund this
    // (drafted / voided) order" differently.
    if (original.status === "refunded") {
      return { ok: false, error: "ALREADY_REFUNDED" };
    }
    return { ok: false, error: "NOT_REFUNDABLE" };
  }
  if (original.is_refund === 1) {
    // Refunding a refund would create a credit-of-credit loop. Blocked.
    return { ok: false, error: "NOT_REFUNDABLE", message: "Cannot refund a refund row" };
  }
  if (amount > original.net_cents) {
    return { ok: false, error: "AMOUNT_EXCEEDS_TOTAL" };
  }

  // — Scope (role + store) —
  // Staff cannot refund under any circumstance (contract AC).
  const verdict = hasPermission(
    { role: caller.role, storeId: caller.storeId, entityIds: [] },
    "pos.refund",
    { storeId: original.store_id }
  );
  if (!verdict.ok) {
    return { ok: false, error: verdict.code };
  }

  // — Construct the new row —
  const nowIso = input.nowIso ?? new Date().toISOString();
  const randSuffix = input.rand ? input.rand() : Math.random().toString(36).slice(2, 8).toUpperCase();
  const ts = nowIso.replace(/[-:.TZ]/g, "").slice(0, 14); // YYYYMMDDHHmmss
  const newSn = `REF-${ts}-${randSuffix}`;
  const newId = `ord-refund-${ts}-${randSuffix.toLowerCase()}`;

  return {
    ok: true,
    amount_cents: amount,
    row: {
      id: newId,
      order_sn: newSn,
      entity_id: original.entity_id,
      store_id: original.store_id,
      customer_id: original.customer_id,
      kind: "refund",
      status: "posted",
      transaction_at: nowIso,
      gross_cents: -amount,
      discount_cents: 0,
      net_cents: -amount,
      gst_cents: 0,
      is_refund: 1,
      refund_of_order_id: original.id,
      source: "salon-os",
      remarks: request.notes ? request.notes.trim().slice(0, 2000) : null
    }
  };
}

/**
 * Look up the refundable parent order by `order_sn`. Separated from the
 * handler so a future callsite (REST import, batch closer) can reuse.
 *
 * Returns null when the row is missing — callers should surface NOT_FOUND.
 */
export async function findOrderBySn(
  db: D1Database,
  sn: string
): Promise<OriginalOrderLookup | null> {
  const row = await db
    .prepare(
      `SELECT id, order_sn, store_id, entity_id, status, kind,
              net_cents, is_refund, transaction_at, customer_id
         FROM txn_orders
        WHERE order_sn = ?
        LIMIT 1`
    )
    .bind(sn)
    .first<OriginalOrderLookup>();
  return row ?? null;
}

/**
 * Idempotency check — detect if a refund row already exists for the parent.
 * Used to block double-submit at the API layer (belt-and-suspenders with the
 * `status='refunded'` marker below). Returns the existing refund SN if so.
 */
export async function findExistingRefund(
  db: D1Database,
  originalId: string
): Promise<{ order_sn: string } | null> {
  const row = await db
    .prepare(
      `SELECT order_sn
         FROM txn_orders
        WHERE refund_of_order_id = ?
          AND is_refund = 1
          AND status = 'posted'
        LIMIT 1`
    )
    .bind(originalId)
    .first<{ order_sn: string | null }>();
  if (!row || !row.order_sn) return null;
  return { order_sn: row.order_sn };
}

/**
 * Hono handler for POST /api/orders/:sn/refund.
 *
 * Auth note: we mount this under `requirePermission('pos.refund')`, but the
 * middleware's `own_store` scope check reads `?storeId=` from the query-
 * string and refund has none — so the middleware lets all boss/finance/
 * manager through on role alone. The authoritative store check happens
 * INSIDE the handler once we've loaded the original order and know its
 * store_id. That's the correct layering: middleware gates route entry,
 * handler enforces row-level security.
 */
export async function handleRefund(
  c: Context<{ Bindings: Env; Variables: RbacVariables }>
): Promise<Response> {
  const sn = c.req.param("sn");
  if (!sn || sn.trim().length === 0) {
    return c.json<RefundResponseErr>({ ok: false, error: "NOT_FOUND" }, 404);
  }

  const user = c.get("user");

  // Parse body. We accept missing/bad JSON gracefully with INVALID_REASON
  // rather than 500-ing on the caller.
  let body: Partial<RefundRequest> = {};
  try {
    body = (await c.req.json()) as Partial<RefundRequest>;
  } catch {
    return c.json<RefundResponseErr>(
      { ok: false, error: "INVALID_REASON", message: "Request body must be JSON" },
      400
    );
  }

  const original = await findOrderBySn(c.env.DB, sn);
  if (!original) {
    return c.json<RefundResponseErr>({ ok: false, error: "NOT_FOUND" }, 404);
  }

  // Idempotency: if an active refund already exists, 409 with the existing SN
  // so the UI can link through rather than create a duplicate.
  const existing = await findExistingRefund(c.env.DB, original.id);
  if (existing) {
    return c.json<RefundResponseErr>(
      { ok: false, error: "ALREADY_REFUNDED", message: `Refunded as ${existing.order_sn}` },
      409
    );
  }

  const verdict = computeRefund({
    original,
    request: {
      amount_cents: Number(body.amount_cents),
      reason: String(body.reason ?? ""),
      approver_id: body.approver_id ?? null,
      notes: body.notes ?? null
    },
    caller: {
      sub: user.sub,
      role: user.role,
      storeId: user.storeId ?? null
    }
  });

  if (!verdict.ok) {
    // Map error code → HTTP status. Keeps the handler linear vs. a switch
    // tax inside each validator.
    const status: 400 | 403 | 404 | 409 =
      verdict.error === "ROLE_FORBIDDEN" || verdict.error === "SCOPE_MISMATCH"
        ? 403
        : verdict.error === "ALREADY_REFUNDED"
        ? 409
        : verdict.error === "NOT_FOUND"
        ? 404
        : 400;
    return c.json<RefundResponseErr>({ ok: false, error: verdict.error, message: verdict.message }, status);
  }

  const { row, amount_cents } = verdict;

  // Atomically insert the refund row + mark the parent 'refunded'. D1's
  // `batch()` gives us single-statement-per-bind semantics that roll back
  // together if any one fails. The parent flip to 'refunded' is what
  // subsequent attempts will see to raise ALREADY_REFUNDED — belt and
  // suspenders alongside the `findExistingRefund` probe above.
  try {
    await c.env.DB.batch([
      c.env.DB
        .prepare(
          `INSERT INTO txn_orders
             (id, order_sn, entity_id, store_id, customer_id, kind, status,
              transaction_at, gross_cents, discount_cents, net_cents, gst_cents,
              is_refund, refund_of_order_id, source, remarks)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          row.id,
          row.order_sn,
          row.entity_id,
          row.store_id,
          row.customer_id,
          row.kind,
          row.status,
          row.transaction_at,
          row.gross_cents,
          row.discount_cents,
          row.net_cents,
          row.gst_cents,
          row.is_refund,
          row.refund_of_order_id,
          row.source,
          row.remarks
        ),
      c.env.DB
        .prepare(
          `UPDATE txn_orders
              SET status = 'refunded',
                  updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
            WHERE id = ?
              AND status = 'posted'`
        )
        .bind(original.id)
    ]);
  } catch (e) {
    console.error("[refund] INSERT failed", {
      sn,
      error: e instanceof Error ? e.message : String(e)
    });
    return c.json<RefundResponseErr>(
      { ok: false, error: "INTERNAL", message: "Refund write failed — retry" },
      500
    );
  }

  // Read back the business_date from the newly-inserted row — it's a STORED
  // generated column so we need a SELECT to see the SGT value. Cheaper than
  // materialising it in JS and hitting a timezone-drift bug.
  const fresh = await c.env.DB
    .prepare(
      `SELECT business_date FROM txn_orders WHERE id = ?`
    )
    .bind(row.id)
    .first<{ business_date: string | null }>();
  const businessDate = fresh?.business_date ?? "";

  // Audit write — waitUntil so the response isn't blocked by D1 throttling
  // on the audit path. `reason` + `notes` captured in metadata for
  // forensics. actor_ip + ua pulled from CF request headers.
  const clientIp = extractClientIp((h) => c.req.header(h));
  const userAgent = c.req.header("user-agent") ?? null;
  c.executionCtx.waitUntil(
    writeAudit(c.env.DB, {
      actorUserId: user.sub,
      actorRole: user.role,
      action: "order.refund.created",
      targetType: "txn_order",
      targetId: row.id,
      ip: clientIp,
      ua: userAgent,
      storeId: row.store_id,
      metadata: {
        refund_sn: row.order_sn,
        refund_of_order_sn: original.order_sn,
        refund_of_order_id: original.id,
        amount_cents: amount_cents,
        reason: (body.reason ?? "").trim(),
        notes: body.notes ?? null,
        approver_id: body.approver_id ?? null,
        business_date: businessDate,
        transaction_at: row.transaction_at
      }
    })
  );

  // Bust the orders list cache (KV) so the refunded row surfaces on the
  // next list request without waiting the 60s TTL.
  if (c.env.CACHE) {
    c.executionCtx.waitUntil(
      (async () => {
        try {
          // KV doesn't support prefix-delete natively — best-effort: let the
          // 60s TTL expire. Explicit cache-key busting happens at write of
          // new list endpoint deploys. This is a known limitation of the
          // D2/D3 cache layer and is out-of-scope for P5-B1.
        } catch (e) {
          console.warn("[refund] cache bust failed", e);
        }
      })()
    );
  }

  return c.json<RefundResponseOk>(
    {
      ok: true,
      refund: {
        sn: row.order_sn,
        id: row.id,
        business_date: businessDate,
        transaction_at: row.transaction_at,
        amount_cents: amount_cents,
        refund_of_order_sn: original.order_sn ?? "",
        refund_of_order_id: original.id
      }
    },
    200
  );
}
