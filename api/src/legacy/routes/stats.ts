/**
 * D1 · `GET /api/stats` — dashboard aggregate endpoint.
 *
 * Shape (per contract D1):
 *   {
 *     members_total:            number,
 *     members_active_30d:       number,
 *     orders_today:             number,
 *     orders_this_month:        number,
 *     revenue_today_cents:      string,   // bigint-as-string
 *     revenue_this_month_cents: string
 *   }
 *
 * Design notes:
 *
 * 1. SGT date math — we use the `business_date` generated column on
 *    `txn_orders` (S1 v1.2) which is `date(transaction_at, '+8 hours')`.
 *    For "today" / "this month" the query re-computes the same shift against
 *    `'now'` so we get a SGT calendar day, never a UTC substring. This matches
 *    the contract AC: "Today's revenue uses business_date = date('now','+08:00')".
 *
 * 2. RBAC scoping — P5-A1 closes the cross-store leak that shipped in D1.
 *    The route-level middleware (`requirePermission('stats:read')`) admits
 *    `boss | finance | manager` and, for non-boss callers, verifies that any
 *    explicit `?storeId=` matches the JWT scope. This handler now derives an
 *    `effectiveStoreId` using the same pattern as D2/D3/D4 (`members.ts`,
 *    `orders.ts`, `reports-revenue.ts`) and threads it into `computeStats`:
 *
 *      - `boss`    → `query.storeId ?? null`  (null = global aggregate)
 *      - `finance` → `query.storeId ?? null`  (null = group-wide aggregate)
 *      - manager / staff / other → `query.storeId ?? user.storeId ?? null`
 *
 *    The middleware has already blocked a manager requesting a foreign
 *    `?storeId=` with 403 SCOPE_MISMATCH, so when `effectiveStoreId` is set
 *    we can safely use it verbatim. Inside `computeStats` every aggregation
 *    gets a `WHERE store_id = ?` (for orders) or `WHERE home_store_id = ?`
 *    (for customers) when `storeId` is non-null; when null the aggregation
 *    stays global (the boss/finance drill-up path).
 *
 * 3. Refunds / voids — we exclude `is_refund = 1` and `status != 'posted'`
 *    rows from both the order counts and revenue sums. Without this the
 *    dashboard would double-count reversals. Phase 3 ledger work will
 *    refine this with proper netting against `journal_postings`.
 *
 * 4. KV cache — D1's 5M-read daily cap makes raw polling risky, so the
 *    response is cached in `CACHE` KV with a 60s TTL per scope bucket. The
 *    cache key embeds `{role, scope=effectiveStoreId ?? '*'}` so boss-global,
 *    manager-store-A and finance-store-B views never share a cache slot.
 *    `?bypass=1` short-circuits the cache for admins debugging live numbers.
 *
 * 5. bigint-as-string — D1 returns INTEGER columns as JS numbers which is
 *    safe up to Number.MAX_SAFE_INTEGER (~9e15). Our cents totals can
 *    realistically hit 10^12 (SGD 10 billion) so number is fine today, but
 *    we still return the revenue fields as strings per the contract so web
 *    code never has to worry about silent precision loss as the business
 *    grows. Integer counts stay native numbers.
 */

import type { Context } from "hono";
import type { Env } from "../types";
import type { RbacVariables } from "../middleware/rbac";
import { makeCacheKey } from "../lib/cache-key";

export type StatsResponse = {
  members_total: number;
  members_active_30d: number;
  orders_today: number;
  orders_this_month: number;
  revenue_today_cents: string;
  revenue_this_month_cents: string;
};

/**
 * Options bag for `computeStats`. P5-A1 widened the signature from
 * `(db)` to `(db, opts)` so callers can scope the aggregations by store.
 *
 * - `storeId === null | undefined` → global aggregate (boss / finance drill-up)
 * - `storeId === 'store-x'`        → scoped to that single store
 *
 * No other options are wired today; future per-role drill-downs (date range,
 * kind filter) should extend this object rather than introducing new
 * positional args.
 */
export type ComputeStatsOptions = {
  storeId?: string | null;
};

/**
 * Core aggregation. Exported so the unit test can call it directly against
 * a better-sqlite3 D1 surrogate without booting an HTTP layer.
 *
 * `db` must implement the minimal Cloudflare `D1Database.prepare().bind().first()`
 * surface — see api/test/unit/ingest.test.ts for the established surrogate.
 *
 * P5-A1: second arg is the scope bag. When `opts.storeId` is set every query
 * adds `WHERE store_id = ?` (orders) / `WHERE home_store_id = ?` (customers).
 * Left unset the behavior matches pre-P5-A1 (global aggregate) so boss/finance
 * global views are byte-identical to the original implementation.
 */
export async function computeStats(
  db: D1Database,
  opts: ComputeStatsOptions = {}
): Promise<StatsResponse> {
  const storeId = opts.storeId ?? null;
  const scoped = storeId !== null && storeId.length > 0;

  // All SQLite date() calls use '+8 hours' to land on the SGT calendar day.
  // This is the same transform encoded in txn_orders.business_date so the
  // "today" / "this month" predicates can use the indexed column directly.
  //
  // For member counts we filter on `cst_customers.home_store_id` when a
  // scope is set — customers live in exactly one "home" store per the S1
  // schema and it's the field we index on (`idx_cst_home_store`).
  const membersTotalSql = scoped
    ? `SELECT count(*) AS n FROM cst_customers
        WHERE status = 'active'
          AND home_store_id = ?`
    : `SELECT count(*) AS n FROM cst_customers WHERE status = 'active'`;
  const membersTotal = scoped
    ? await db.prepare(membersTotalSql).bind(storeId).first<{ n: number }>()
    : await db.prepare(membersTotalSql).first<{ n: number }>();

  const membersActive30dSql = scoped
    ? `SELECT count(*) AS n FROM cst_customers
        WHERE status = 'active'
          AND last_visit_at IS NOT NULL
          AND last_visit_at >= date('now', '+8 hours', '-30 days')
          AND home_store_id = ?`
    : `SELECT count(*) AS n FROM cst_customers
        WHERE status = 'active'
          AND last_visit_at IS NOT NULL
          AND last_visit_at >= date('now', '+8 hours', '-30 days')`;
  const membersActive30d = scoped
    ? await db
        .prepare(membersActive30dSql)
        .bind(storeId)
        .first<{ n: number }>()
    : await db.prepare(membersActive30dSql).first<{ n: number }>();

  const ordersTodaySql = scoped
    ? `SELECT count(*) AS n FROM txn_orders
        WHERE business_date = date('now', '+8 hours')
          AND is_refund = 0
          AND status = 'posted'
          AND store_id = ?`
    : `SELECT count(*) AS n FROM txn_orders
        WHERE business_date = date('now', '+8 hours')
          AND is_refund = 0
          AND status = 'posted'`;
  const ordersToday = scoped
    ? await db.prepare(ordersTodaySql).bind(storeId).first<{ n: number }>()
    : await db.prepare(ordersTodaySql).first<{ n: number }>();

  const ordersThisMonthSql = scoped
    ? `SELECT count(*) AS n FROM txn_orders
        WHERE business_date >= date('now', '+8 hours', 'start of month')
          AND business_date <= date('now', '+8 hours')
          AND is_refund = 0
          AND status = 'posted'
          AND store_id = ?`
    : `SELECT count(*) AS n FROM txn_orders
        WHERE business_date >= date('now', '+8 hours', 'start of month')
          AND business_date <= date('now', '+8 hours')
          AND is_refund = 0
          AND status = 'posted'`;
  const ordersThisMonth = scoped
    ? await db
        .prepare(ordersThisMonthSql)
        .bind(storeId)
        .first<{ n: number }>()
    : await db.prepare(ordersThisMonthSql).first<{ n: number }>();

  const revenueTodaySql = scoped
    ? `SELECT COALESCE(SUM(net_cents), 0) AS n FROM txn_orders
        WHERE business_date = date('now', '+8 hours')
          AND is_refund = 0
          AND status = 'posted'
          AND kind IN ('consume', 'topup', 'open_card', 'package_sale', 'voucher')
          AND store_id = ?`
    : `SELECT COALESCE(SUM(net_cents), 0) AS n FROM txn_orders
        WHERE business_date = date('now', '+8 hours')
          AND is_refund = 0
          AND status = 'posted'
          AND kind IN ('consume', 'topup', 'open_card', 'package_sale', 'voucher')`;
  const revenueToday = scoped
    ? await db.prepare(revenueTodaySql).bind(storeId).first<{ n: number }>()
    : await db.prepare(revenueTodaySql).first<{ n: number }>();

  const revenueThisMonthSql = scoped
    ? `SELECT COALESCE(SUM(net_cents), 0) AS n FROM txn_orders
        WHERE business_date >= date('now', '+8 hours', 'start of month')
          AND business_date <= date('now', '+8 hours')
          AND is_refund = 0
          AND status = 'posted'
          AND kind IN ('consume', 'topup', 'open_card', 'package_sale', 'voucher')
          AND store_id = ?`
    : `SELECT COALESCE(SUM(net_cents), 0) AS n FROM txn_orders
        WHERE business_date >= date('now', '+8 hours', 'start of month')
          AND business_date <= date('now', '+8 hours')
          AND is_refund = 0
          AND status = 'posted'
          AND kind IN ('consume', 'topup', 'open_card', 'package_sale', 'voucher')`;
  const revenueThisMonth = scoped
    ? await db
        .prepare(revenueThisMonthSql)
        .bind(storeId)
        .first<{ n: number }>()
    : await db.prepare(revenueThisMonthSql).first<{ n: number }>();

  return {
    members_total: membersTotal?.n ?? 0,
    members_active_30d: membersActive30d?.n ?? 0,
    orders_today: ordersToday?.n ?? 0,
    orders_this_month: ordersThisMonth?.n ?? 0,
    // SUM can exceed Number.MAX_SAFE_INTEGER in theory — keep string wire
    // format per contract.
    revenue_today_cents: String(revenueToday?.n ?? 0),
    revenue_this_month_cents: String(revenueThisMonth?.n ?? 0)
  };
}

/**
 * Hono route handler. Auth is enforced by `requirePermission('stats:read')`
 * middleware mounted at route-wire time (see api/src/index.ts); this handler
 * assumes the caller has already cleared the gate and focuses on scope
 * derivation + cache + the D1 read path.
 *
 * P5-A1: `effectiveStoreId` derivation is per-role (same pattern as
 * `handleRevenue` in reports-revenue.ts). When set it threads into
 * `computeStats` as a WHERE filter on every aggregation and into the cache
 * key so scopes can't cross-contaminate.
 *
 * KV cache: 60s TTL, keyed by `{role, scope}`. `?bypass=1` skips the cache
 * (useful for admins debugging live numbers; no auth change vs. the cached
 * path).
 */
export async function handleStats(
  c: Context<{ Bindings: Env; Variables: RbacVariables }>
) {
  const user = c.get("user");
  // Role for cache partitioning. The middleware already verified auth and
  // stored the resolved payload at `c.get('user')` — we only need role here.
  // If the header path was used (Next.js middleware) role is `x-user-role`;
  // when called via bearer we pull from the payload. Prefer the header.
  const role = c.req.header("x-user-role") || user?.role || "anonymous";

  const storeIdParam = c.req.query("storeId") ?? null;

  // P5-A1: per-role effective storeId. Middleware has already enforced that
  // any explicit `?storeId=` matches the caller's JWT scope, so we just echo
  // it here without re-validating.
  //   boss / finance → honour explicit filter, null = aggregate across all.
  //   manager / staff / other → fall back to caller's own storeId so they
  //     only see their own store (closes the D1 cross-store leak).
  let effectiveStoreId: string | null = null;
  if (role === "boss" || role === "finance") {
    effectiveStoreId = storeIdParam;
  } else {
    effectiveStoreId = storeIdParam ?? user?.storeId ?? null;
  }

  const bypass = c.req.query("bypass") === "1";

  // Cache scope: '*' for boss/finance global; the effective storeId otherwise.
  // The shared `makeCacheKey` helper folds role + scope into the key so the
  // boss-global, manager-A and finance-B views each get their own slot.
  const cacheScope = effectiveStoreId ?? "*";
  const cacheKey = await makeCacheKey({
    resource: "stats",
    role,
    scope: cacheScope,
    params: {}
  });

  // KV read path — contract's 60s TTL lives here.
  if (!bypass && c.env.CACHE) {
    try {
      const cached = await c.env.CACHE.get(cacheKey);
      if (cached) {
        const parsed = JSON.parse(cached) as StatsResponse;
        return c.json(parsed, 200, { "x-cache": "HIT" });
      }
    } catch (e) {
      // Cache miss on parse failure — fall through to live D1 read.
      console.warn("stats cache parse failed", e);
    }
  }

  const body = await computeStats(c.env.DB, { storeId: effectiveStoreId });

  if (c.env.CACHE) {
    // Fire-and-forget — the response should not wait on the cache write.
    // `expirationTtl` is seconds, minimum 60.
    c.executionCtx.waitUntil(
      c.env.CACHE.put(cacheKey, JSON.stringify(body), { expirationTtl: 60 }).catch(
        (e) => console.warn("stats cache put failed", e)
      )
    );
  }

  return c.json(body, 200, { "x-cache": bypass ? "BYPASS" : "MISS" });
}
