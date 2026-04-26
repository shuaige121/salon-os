/**
 * D4 · `GET /api/reports/revenue` — aggregated revenue report.
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * P5-C1 extension (2026-04) — drill-down `groupBy` modes
 * ───────────────────────────────────────────────────────────────────────────
 * The original D4 contract baked in `groupBy ∈ {day, month}` with rows keyed
 * by `(period, store_id)`. P5-C1 wires the 7 live report sub-pages
 * (daily / monthly / by-store / by-service / by-staff / payment-methods /
 * topup) onto the same endpoint by widening `groupBy` to:
 *
 *   day              — existing (period = YYYY-MM-DD, one row per store×day)
 *   month            — existing (period = YYYY-MM,   one row per store×month)
 *   store            — NEW, one aggregate row per store over the full range.
 *                      Row keys: store_id, store_name. Extra metrics:
 *                      consume_cents, topup_cents, package_cents. The by-store
 *                      page previously leaked all-tenant data to managers —
 *                      this mode is scope-enforced server-side so a manager
 *                      sees exactly their own-store row (1 row).
 *   service          — NEW, aggregate by service category. Joins
 *                      txn_order_items → prd_products → prd_categories, sums
 *                      line_total_cents over non-refund posted orders.
 *                      Row keys: service_id (category_id or 'uncategorised'),
 *                      service_name. Metrics: revenue_cents, txn_count,
 *                      avg_ticket_cents.
 *   staff            — NEW, aggregate by operator. Joins on operator_id →
 *                      emp_employees. Row keys: staff_id, staff_name,
 *                      store_name (home store). Metrics: gross_cents, net_cents,
 *                      txn_count, avg_ticket_cents, commission_cents.
 *                      Refund orders included only in refund_cents/count.
 *   payment_method   — NEW, aggregate by payment method. Joins
 *                      txn_payments (line level) → fin_payment_methods.
 *                      Row keys: payment_method (method_type),
 *                      payment_method_display (display_name). Metrics:
 *                      amount_cents, txn_count, share_pct.
 *
 * `?kind=topup` filter path is the same SQL surface — just narrows the kind
 * predicate on txn_orders. Used by the topup sub-page.
 *
 * RBAC: identical across all modes — `effectiveStoreId` is derived from role:
 *   - boss / finance → echo `?storeId=` (null = aggregate over every store
 *     they can see).
 *   - manager / other → fall back to `user.storeId` (middleware already
 *     enforces `?storeId=` matches). This is what closes the by-store leak.
 *
 * Response shape is a discriminated union keyed by `groupBy`; all rows still
 * carry `*_cents` as bigint-as-string. New optional columns are only set for
 * the mode that produces them so the web client can type-narrow cleanly.
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Legacy design notes (day/month modes — still accurate):
 *
 * 1. SGT-correct time-series aggregation — we group on `txn_orders.business_date`
 *    (S1 v1.2 STORED GENERATED column, `date(transaction_at, '+8 hours')`).
 *    Aggregating on this column avoids the UTC→SGT skew where an order posted
 *    at 23:59 SGT would otherwise land on the UTC next-day substring. Both
 *    the group key and the `BETWEEN ? AND ?` range predicate use this column
 *    so the indexed `idx_orders_business_date` path is taken.
 *
 *    For `groupBy=month` we shorten the key to `substr(business_date, 1, 7)`
 *    which yields `'YYYY-MM'`. That preserves SGT semantics because the
 *    business_date is already SGT.
 *
 * 2. Gross vs. net vs. refund — we fold all three into a single SQL pass to
 *    keep the route under the 2s D1 budget on 90-day ranges:
 *
 *      - gross  = SUM(CASE WHEN is_refund = 0 THEN gross_cents ELSE 0 END)
 *      - net    = SUM(CASE WHEN is_refund = 0 THEN net_cents   ELSE 0 END)
 *      - gst    = SUM(CASE WHEN is_refund = 0 THEN gst_cents   ELSE 0 END)
 *      - refund = SUM(CASE WHEN is_refund = 1 THEN net_cents   ELSE 0 END)
 *      - txn_count    = COUNT(CASE WHEN is_refund = 0 THEN 1 END)
 *      - refund_count = COUNT(CASE WHEN is_refund = 1 THEN 1 END)
 *
 *    Status filter is `status = 'posted'` on both sides — drafts/voids never
 *    contribute. Refunds stay in the result as their own columns so the web
 *    can plot refund bars without a second round-trip.
 *
 * 3. `kind` filter — optional. When unset we count the same revenue-kind set
 *    the D1 stats route uses (`consume / topup / open_card / package_sale /
 *    voucher`) for the non-refund side so we don't accidentally double-count
 *    with `refund` rows (which carry `is_refund=1` AND `kind='refund'`, but
 *    being explicit guards against future kind additions). When set, we pass
 *    it through verbatim and let the caller narrow further.
 *
 * 4. RBAC scope — `reports:read` has `scope: 'own_store'` in permissions.ts
 *    (boss + finance + manager). The rbac middleware enforces a store match
 *    on the query param when present. Handler derives `effectiveStoreId`:
 *      - boss / finance  → `params.storeId ?? null` (no fallback; null = aggregate).
 *      - manager / other → `params.storeId ?? user.storeId` (scope to own store).
 *    Boss still bypasses scope enforcement via the `role === 'boss'` short-circuit
 *    in hasPermission(). Finance typically has `storeId = null` in JWT and is
 *    expected to call without `?storeId=` (the middleware allows that path).
 *
 * 5. KV cache — same shape as D2: 60s TTL, key includes role + scope=* plus
 *    hash(from/to/groupBy/storeId/kind). Reports are heavier than members
 *    (group by + multi-SUM) so the cache hit is more valuable.
 *
 * 6. bigint-as-string — SGD 10B+ is realistic at 90-day aggregate across
 *    large operations; we stringify SUM results to avoid silent precision
 *    loss on the wire. COUNTs stay native numbers.
 */

import type { Context } from "hono";
import type { Env } from "../types";
import { makeCacheKey } from "../lib/cache-key";
import type { RbacVariables } from "../middleware/rbac";

/**
 * Widened groupBy enum. `day`/`month` keep the original (period, store_id)
 * shape; the five new modes collapse period and produce a single aggregate
 * row per store/service/staff/payment_method over the full `from..to` range.
 */
export type RevenueGroupBy =
  | "day"
  | "month"
  | "store"
  | "service"
  | "staff"
  | "payment_method";

/**
 * Unified row shape — fields populated depend on `groupBy`. All `*_cents`
 * stay STRING (bigint-as-string) on the wire. Optional fields are absent
 * when the mode doesn't produce them.
 *
 *  day / month   → period + store_id + gross/net/refund/gst/txn/refund_count
 *  store         → store_id + store_name + gross/net/refund/gst/txn/refund_count
 *                  + consume_cents + topup_cents + package_cents
 *  service       → service_id + service_name + revenue_cents + txn_count
 *                  + avg_ticket_cents
 *  staff         → staff_id + staff_name + store_name (home store)
 *                  + gross_cents + net_cents + refund_cents + txn_count
 *                  + avg_ticket_cents + commission_cents
 *  payment_method→ payment_method + payment_method_display
 *                  + amount_cents + txn_count + share_pct
 */
export interface RevenueRow {
  // common to day/month
  period?: string;
  // common to day/month/store/staff
  store_id?: string;
  store_name?: string;
  gross_cents?: string;
  net_cents?: string;
  refund_cents?: string;
  gst_cents?: string;
  txn_count?: number;
  refund_count?: number;
  // store-mode extras
  consume_cents?: string;
  topup_cents?: string;
  package_cents?: string;
  // service-mode
  service_id?: string;
  service_name?: string;
  revenue_cents?: string;
  avg_ticket_cents?: string;
  // staff-mode extras
  staff_id?: string;
  staff_name?: string;
  commission_cents?: string;
  // payment-method-mode
  payment_method?: string;
  payment_method_display?: string;
  amount_cents?: string;
  share_pct?: number;
}

export interface RevenueResponse {
  from: string;
  to: string;
  groupBy: RevenueGroupBy;
  rows: RevenueRow[];
}

export interface RevenueFilters {
  /** SGT calendar date inclusive lower bound, `YYYY-MM-DD`. Required. */
  from: string;
  /** SGT calendar date inclusive upper bound, `YYYY-MM-DD`. Required. */
  to: string;
  /** Group rows by single day (default), month, or one of the drill-down dims. */
  groupBy?: RevenueGroupBy | null;
  /** Optional exact store_id filter. */
  storeId?: string | null;
  /**
   * Optional `kind` filter (e.g. `'consume'` or `'topup'`). If unset, the
   * non-refund side is restricted to the revenue-kind set used by D1 stats.
   */
  kind?: string | null;
}

const REVENUE_KINDS = [
  "consume",
  "topup",
  "open_card",
  "package_sale",
  "voucher"
] as const;

const VALID_GROUP_BY: ReadonlySet<RevenueGroupBy> = new Set([
  "day",
  "month",
  "store",
  "service",
  "staff",
  "payment_method"
]);

/** Light shape-check on YYYY-MM-DD. Prevents SQL injection via the BETWEEN. */
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isValidDate(s: string): boolean {
  return DATE_RE.test(s);
}

/**
 * Normalise + validate filters. Returns a `{ ok:true, value }` / `{ ok:false,
 * error }` discriminated union so the handler can return 400 cleanly without
 * the pure compute fn throwing.
 */
export function normaliseRevenueFilters(filters: RevenueFilters):
  | {
      ok: true;
      value: {
        from: string;
        to: string;
        groupBy: RevenueGroupBy;
        storeId: string | null;
        kind: string | null;
      };
    }
  | { ok: false; error: string } {
  const from = (filters.from ?? "").trim();
  const to = (filters.to ?? "").trim();
  if (!isValidDate(from)) return { ok: false, error: "INVALID_FROM" };
  if (!isValidDate(to)) return { ok: false, error: "INVALID_TO" };
  if (from > to) return { ok: false, error: "FROM_AFTER_TO" };

  // P5-C1 widened groupBy: accept day/month/store/service/staff/payment_method.
  // Anything else falls back to `day` to preserve the legacy default.
  const requested = filters.groupBy ?? "day";
  const groupBy: RevenueGroupBy = VALID_GROUP_BY.has(requested as RevenueGroupBy)
    ? (requested as RevenueGroupBy)
    : "day";

  const storeId =
    filters.storeId && filters.storeId.trim().length > 0
      ? filters.storeId.trim()
      : null;

  const kind =
    filters.kind && filters.kind.trim().length > 0 ? filters.kind.trim() : null;

  return { ok: true, value: { from, to, groupBy, storeId, kind } };
}

/**
 * Build the shared WHERE clause used by every mode. Returns the SQL snippet
 * starting with `business_date BETWEEN …` plus the bindings vector in the
 * same order. Callers append their mode-specific GROUP BY / JOIN sugar.
 *
 * The non-refund `kind` predicate here applies to the `txn_orders` table.
 * Modes that reason over `txn_order_items` or `txn_payments` still include
 * this via a sub-query / join on the filtered orders set, so refund/status/
 * date/kind semantics stay consistent across drill-downs.
 */
function buildOrderFilter(args: {
  from: string;
  to: string;
  storeId: string | null;
  kind: string | null;
}): { clause: string; bindings: unknown[] } {
  const bindings: unknown[] = [args.from, args.to];
  let kindClause: string;
  if (args.kind) {
    kindClause = "AND o.kind = ?";
    bindings.push(args.kind);
  } else {
    const quoted = REVENUE_KINDS.map((k) => `'${k}'`).join(", ");
    kindClause = `AND o.kind IN (${quoted})`;
  }
  let storeClause = "";
  if (args.storeId) {
    storeClause = "AND o.store_id = ?";
    bindings.push(args.storeId);
  }
  const clause = `
    o.business_date BETWEEN ? AND ?
    AND o.status = 'posted'
    ${kindClause}
    ${storeClause}
  `;
  return { clause, bindings };
}

/**
 * Pure aggregation. Exported so the unit test can hit it directly against a
 * better-sqlite3 D1 surrogate (see api/test/unit/reports-revenue.test.ts).
 *
 * Throws on invalid input — the handler validates BEFORE calling this so a
 * throw here would indicate a bug in the route wiring.
 */
export async function computeRevenue(
  db: D1Database,
  filters: RevenueFilters
): Promise<RevenueResponse> {
  const parsed = normaliseRevenueFilters(filters);
  if (!parsed.ok) {
    throw new Error(`invalid revenue filters: ${parsed.error}`);
  }
  const { from, to, groupBy, storeId, kind } = parsed.value;

  switch (groupBy) {
    case "day":
    case "month":
      return computeRevenueByPeriod(db, { from, to, groupBy, storeId, kind });
    case "store":
      return computeRevenueByStore(db, { from, to, storeId, kind });
    case "service":
      return computeRevenueByService(db, { from, to, storeId, kind });
    case "staff":
      return computeRevenueByStaff(db, { from, to, storeId, kind });
    case "payment_method":
      return computeRevenueByPaymentMethod(db, { from, to, storeId, kind });
    default:
      // Exhaustiveness guard — the normaliser already narrowed this.
      throw new Error(`unsupported groupBy: ${String(groupBy)}`);
  }
}

// ── day / month — original path ───────────────────────────────────────────

async function computeRevenueByPeriod(
  db: D1Database,
  args: {
    from: string;
    to: string;
    groupBy: "day" | "month";
    storeId: string | null;
    kind: string | null;
  }
): Promise<RevenueResponse> {
  const { from, to, groupBy } = args;
  const periodExpr =
    groupBy === "month" ? "substr(o.business_date, 1, 7)" : "o.business_date";

  const { clause, bindings } = buildOrderFilter(args);

  const sql = `
    SELECT
      ${periodExpr}                                            AS period,
      o.store_id                                               AS store_id,
      COALESCE(SUM(CASE WHEN o.is_refund = 0 THEN o.gross_cents ELSE 0 END), 0) AS gross_cents,
      COALESCE(SUM(CASE WHEN o.is_refund = 0 THEN o.net_cents   ELSE 0 END), 0) AS net_cents,
      COALESCE(SUM(CASE WHEN o.is_refund = 1 THEN o.net_cents   ELSE 0 END), 0) AS refund_cents,
      COALESCE(SUM(CASE WHEN o.is_refund = 0 THEN o.gst_cents   ELSE 0 END), 0) AS gst_cents,
      COALESCE(SUM(CASE WHEN o.is_refund = 0 THEN 1             ELSE 0 END), 0) AS txn_count,
      COALESCE(SUM(CASE WHEN o.is_refund = 1 THEN 1             ELSE 0 END), 0) AS refund_count
    FROM txn_orders o
    WHERE ${clause}
    GROUP BY period, o.store_id
    ORDER BY period ASC, o.store_id ASC
  `;

  const res = await db
    .prepare(sql)
    .bind(...bindings)
    .all<{
      period: string;
      store_id: string;
      gross_cents: number;
      net_cents: number;
      refund_cents: number;
      gst_cents: number;
      txn_count: number;
      refund_count: number;
    }>();

  const rows: RevenueRow[] = (res.results ?? []).map((r) => ({
    period: r.period,
    store_id: r.store_id,
    gross_cents: String(r.gross_cents ?? 0),
    net_cents: String(r.net_cents ?? 0),
    refund_cents: String(r.refund_cents ?? 0),
    gst_cents: String(r.gst_cents ?? 0),
    txn_count: Number(r.txn_count ?? 0),
    refund_count: Number(r.refund_count ?? 0)
  }));

  return { from, to, groupBy, rows };
}

// ── store — one aggregate row per store over [from..to] ───────────────────

async function computeRevenueByStore(
  db: D1Database,
  args: {
    from: string;
    to: string;
    storeId: string | null;
    kind: string | null;
  }
): Promise<RevenueResponse> {
  const { from, to } = args;
  const { clause, bindings } = buildOrderFilter(args);

  // LEFT JOIN org_stores so closed/missing stores still show up (they would
  // have had orders at some point). display_name falls back to store_id.
  const sql = `
    SELECT
      o.store_id                                                AS store_id,
      COALESCE(s.display_name, o.store_id)                      AS store_name,
      COALESCE(SUM(CASE WHEN o.is_refund = 0 THEN o.gross_cents ELSE 0 END), 0) AS gross_cents,
      COALESCE(SUM(CASE WHEN o.is_refund = 0 THEN o.net_cents   ELSE 0 END), 0) AS net_cents,
      COALESCE(SUM(CASE WHEN o.is_refund = 1 THEN o.net_cents   ELSE 0 END), 0) AS refund_cents,
      COALESCE(SUM(CASE WHEN o.is_refund = 0 THEN o.gst_cents   ELSE 0 END), 0) AS gst_cents,
      COALESCE(SUM(CASE WHEN o.is_refund = 0 AND o.kind = 'consume'      THEN o.net_cents ELSE 0 END), 0) AS consume_cents,
      COALESCE(SUM(CASE WHEN o.is_refund = 0 AND o.kind = 'topup'        THEN o.net_cents ELSE 0 END), 0) AS topup_cents,
      COALESCE(SUM(CASE WHEN o.is_refund = 0 AND o.kind = 'package_sale' THEN o.net_cents ELSE 0 END), 0) AS package_cents,
      COALESCE(SUM(CASE WHEN o.is_refund = 0 THEN 1             ELSE 0 END), 0) AS txn_count,
      COALESCE(SUM(CASE WHEN o.is_refund = 1 THEN 1             ELSE 0 END), 0) AS refund_count
    FROM txn_orders o
    LEFT JOIN org_stores s ON s.id = o.store_id
    WHERE ${clause}
    GROUP BY o.store_id
    ORDER BY gross_cents DESC, o.store_id ASC
  `;

  const res = await db
    .prepare(sql)
    .bind(...bindings)
    .all<{
      store_id: string;
      store_name: string;
      gross_cents: number;
      net_cents: number;
      refund_cents: number;
      gst_cents: number;
      consume_cents: number;
      topup_cents: number;
      package_cents: number;
      txn_count: number;
      refund_count: number;
    }>();

  const rows: RevenueRow[] = (res.results ?? []).map((r) => ({
    store_id: r.store_id,
    store_name: r.store_name,
    gross_cents: String(r.gross_cents ?? 0),
    net_cents: String(r.net_cents ?? 0),
    refund_cents: String(r.refund_cents ?? 0),
    gst_cents: String(r.gst_cents ?? 0),
    consume_cents: String(r.consume_cents ?? 0),
    topup_cents: String(r.topup_cents ?? 0),
    package_cents: String(r.package_cents ?? 0),
    txn_count: Number(r.txn_count ?? 0),
    refund_count: Number(r.refund_count ?? 0)
  }));

  return { from, to, groupBy: "store", rows };
}

// ── service — join order_items → products → categories ───────────────────

async function computeRevenueByService(
  db: D1Database,
  args: {
    from: string;
    to: string;
    storeId: string | null;
    kind: string | null;
  }
): Promise<RevenueResponse> {
  const { from, to } = args;
  const { clause, bindings } = buildOrderFilter(args);

  // Group by category. Line items without a product (free-text services) or
  // without a category land in a single 'uncategorised' bucket so they stay
  // visible. Refund orders are excluded outright — the service-drill view is
  // about revenue mix, not refund attribution.
  const sql = `
    SELECT
      COALESCE(c.id, 'uncategorised')                                   AS service_id,
      COALESCE(c.name, '未分类')                                        AS service_name,
      COALESCE(SUM(i.line_total_cents), 0)                              AS revenue_cents,
      COUNT(DISTINCT o.id)                                              AS txn_count
    FROM txn_orders o
    INNER JOIN txn_order_items i ON i.order_id = o.id
    LEFT JOIN prd_products p  ON p.id = i.product_id
    LEFT JOIN prd_categories c ON c.id = p.category_id
    WHERE o.is_refund = 0
      AND ${clause}
    GROUP BY service_id, service_name
    ORDER BY revenue_cents DESC, service_name ASC
  `;

  const res = await db
    .prepare(sql)
    .bind(...bindings)
    .all<{
      service_id: string;
      service_name: string;
      revenue_cents: number;
      txn_count: number;
    }>();

  const rows: RevenueRow[] = (res.results ?? []).map((r) => {
    const tx = Number(r.txn_count ?? 0);
    const rev = Number(r.revenue_cents ?? 0);
    const avg = tx > 0 ? Math.round(rev / tx) : 0;
    return {
      service_id: r.service_id,
      service_name: r.service_name,
      revenue_cents: String(rev),
      txn_count: tx,
      avg_ticket_cents: String(avg)
    };
  });

  return { from, to, groupBy: "service", rows };
}

// ── staff — group by operator (→ emp_employees) ──────────────────────────

async function computeRevenueByStaff(
  db: D1Database,
  args: {
    from: string;
    to: string;
    storeId: string | null;
    kind: string | null;
  }
): Promise<RevenueResponse> {
  const { from, to } = args;
  const { clause, bindings } = buildOrderFilter(args);

  // operator_id can be NULL (order not attributed to a stylist). Those fold
  // into a single 'unassigned' bucket so the page still totals to gross.
  // commission_bp is basis points (600 = 6%). Use it directly off emp; line-
  // level commission_cents on txn_order_items is out of scope for this
  // aggregate (the commission-detail report is P5-C2).
  const sql = `
    SELECT
      COALESCE(o.operator_id, 'unassigned')                                AS staff_id,
      COALESCE(e.display_name, o.legacy_operator_name, '未指定')           AS staff_name,
      COALESCE(s.display_name, e.home_store_id, '')                        AS store_name,
      COALESCE(SUM(CASE WHEN o.is_refund = 0 THEN o.gross_cents ELSE 0 END), 0) AS gross_cents,
      COALESCE(SUM(CASE WHEN o.is_refund = 0 THEN o.net_cents   ELSE 0 END), 0) AS net_cents,
      COALESCE(SUM(CASE WHEN o.is_refund = 1 THEN o.net_cents   ELSE 0 END), 0) AS refund_cents,
      COALESCE(SUM(CASE WHEN o.is_refund = 0 THEN 1             ELSE 0 END), 0) AS txn_count,
      COALESCE(MAX(e.commission_bp), 0)                                        AS commission_bp
    FROM txn_orders o
    LEFT JOIN emp_employees e ON e.id = o.operator_id
    LEFT JOIN org_stores s    ON s.id = e.home_store_id
    WHERE ${clause}
    GROUP BY staff_id, staff_name, store_name
    ORDER BY net_cents DESC, staff_name ASC
  `;

  const res = await db
    .prepare(sql)
    .bind(...bindings)
    .all<{
      staff_id: string;
      staff_name: string;
      store_name: string;
      gross_cents: number;
      net_cents: number;
      refund_cents: number;
      txn_count: number;
      commission_bp: number;
    }>();

  const rows: RevenueRow[] = (res.results ?? []).map((r) => {
    const tx = Number(r.txn_count ?? 0);
    const net = Number(r.net_cents ?? 0);
    const avg = tx > 0 ? Math.round(net / tx) : 0;
    const bp = Number(r.commission_bp ?? 0);
    // basis points: commission = net * bp / 10_000 (rounded)
    const commission = Math.round((net * bp) / 10_000);
    return {
      staff_id: r.staff_id,
      staff_name: r.staff_name,
      store_name: r.store_name || "",
      gross_cents: String(r.gross_cents ?? 0),
      net_cents: String(net),
      refund_cents: String(r.refund_cents ?? 0),
      txn_count: tx,
      avg_ticket_cents: String(avg),
      commission_cents: String(commission)
    };
  });

  return { from, to, groupBy: "staff", rows };
}

// ── payment_method — join txn_payments → fin_payment_methods ─────────────

async function computeRevenueByPaymentMethod(
  db: D1Database,
  args: {
    from: string;
    to: string;
    storeId: string | null;
    kind: string | null;
  }
): Promise<RevenueResponse> {
  const { from, to } = args;
  const { clause, bindings } = buildOrderFilter(args);

  // Payments without a method_id (nulls) fold into a single 'unknown' bucket.
  // We group by the method_type primarily so different display_name variants
  // don't fragment the chart; display_name comes from MIN() as a stable pick.
  const sql = `
    SELECT
      COALESCE(m.method_type, 'unknown')                          AS payment_method,
      COALESCE(MIN(m.display_name), COALESCE(m.method_type, '未知')) AS payment_method_display,
      COALESCE(SUM(p.amount_cents), 0)                            AS amount_cents,
      COUNT(*)                                                    AS txn_count
    FROM txn_orders o
    INNER JOIN txn_payments p ON p.order_id = o.id
    LEFT JOIN fin_payment_methods m ON m.id = p.payment_method_id
    WHERE o.is_refund = 0
      AND ${clause}
    GROUP BY payment_method
    ORDER BY amount_cents DESC, payment_method ASC
  `;

  const res = await db
    .prepare(sql)
    .bind(...bindings)
    .all<{
      payment_method: string;
      payment_method_display: string;
      amount_cents: number;
      txn_count: number;
    }>();

  const raw = res.results ?? [];
  const total = raw.reduce((s, r) => s + Number(r.amount_cents ?? 0), 0);

  const rows: RevenueRow[] = raw.map((r) => {
    const amt = Number(r.amount_cents ?? 0);
    const share = total > 0 ? Math.round((amt / total) * 1000) / 10 : 0;
    return {
      payment_method: r.payment_method,
      payment_method_display: r.payment_method_display,
      amount_cents: String(amt),
      txn_count: Number(r.txn_count ?? 0),
      share_pct: share
    };
  });

  return { from, to, groupBy: "payment_method", rows };
}

/**
 * Hono handler. Auth + role pre-checked by `requirePermission('reports:read')`
 * middleware mounted at the route (see api/src/index.ts). Here we only:
 *
 *   1. Parse + validate query params (400 on bad dates / unknown groupBy).
 *   2. Read-through KV cache with a 60s TTL.
 *   3. Call the pure compute fn and shape the response.
 */
export async function handleRevenue(
  c: Context<{ Bindings: Env; Variables: RbacVariables }>
): Promise<Response> {
  const user = c.get("user");
  const role = c.req.header("x-user-role") || user?.role || "anonymous";

  const from = c.req.query("from") ?? "";
  const to = c.req.query("to") ?? "";
  const groupByRaw = (c.req.query("groupBy") ?? "day").toLowerCase();
  // Accept the widened enum; unknowns are normalised to 'day' downstream.
  const groupBy: RevenueGroupBy = VALID_GROUP_BY.has(
    groupByRaw as RevenueGroupBy
  )
    ? (groupByRaw as RevenueGroupBy)
    : "day";
  const storeIdParam = c.req.query("storeId") ?? null;
  const kindParam = c.req.query("kind") ?? null;

  // Wave 2.2.3 D4-mgr-fix: per-role effective storeId.
  //   boss / finance → honour explicit filter, null = aggregate across all.
  //   manager / other → fall back to caller's own storeId so they only see
  //     their store. The middleware has already enforced that any explicit
  //     ?storeId= matches the caller's scope, so we just echo it here.
  //
  // P5-C1 note: this same fallback fixes the by-store leak. When a manager
  // hits `?groupBy=store` without `?storeId=`, the handler injects their own
  // store so the SQL's `AND o.store_id = ?` narrows to a single aggregate row.
  let effectiveStoreId: string | null = null;
  if (role === "boss" || role === "finance") {
    effectiveStoreId = storeIdParam;
  } else {
    effectiveStoreId = storeIdParam ?? user?.storeId ?? null;
  }

  const parsed = normaliseRevenueFilters({
    from,
    to,
    groupBy,
    storeId: effectiveStoreId,
    kind: kindParam
  });
  if (!parsed.ok) {
    return c.json({ ok: false, error: parsed.error }, 400);
  }

  const bypass = c.req.query("bypass") === "1";

  // Cache scope: '*' when no effective store filter (boss/finance aggregate),
  // else the effective storeId. Partitions per-role drill-downs cleanly.
  const cacheScope = parsed.value.storeId ?? "*";

  const cacheKey = await makeCacheKey({
    resource: "reports-revenue",
    role,
    scope: cacheScope,
    params: {
      from: parsed.value.from,
      to: parsed.value.to,
      groupBy: parsed.value.groupBy,
      storeId: parsed.value.storeId,
      kind: parsed.value.kind
    }
  });

  if (!bypass && c.env.CACHE) {
    try {
      const cached = await c.env.CACHE.get(cacheKey);
      if (cached) {
        const parsedBody = JSON.parse(cached) as RevenueResponse;
        return c.json(parsedBody, 200, { "x-cache": "HIT" });
      }
    } catch (e) {
      console.warn("reports-revenue cache parse failed", e);
    }
  }

  const body = await computeRevenue(c.env.DB, parsed.value);

  if (c.env.CACHE) {
    c.executionCtx.waitUntil(
      c.env.CACHE.put(cacheKey, JSON.stringify(body), { expirationTtl: 60 }).catch(
        (e) => console.warn("reports-revenue cache put failed", e)
      )
    );
  }

  return c.json(body, 200, { "x-cache": bypass ? "BYPASS" : "MISS" });
}
