/**
 * P5-C2 · `/api/reports/staff/*` — per-employee report endpoints.
 *
 * Three endpoints live in this file; they share the scope-derivation
 * helpers + the Path B store-binding logic introduced in P5-C2:
 *
 *   GET /api/reports/staff/performance?from&to&storeId=
 *   GET /api/reports/staff/commission?from&to&storeId=&employeeId=
 *   GET /api/reports/staff/attendance?from&to&storeId=
 *
 * Design notes:
 *
 * 1. Permission gate. All three routes mount behind
 *    `requirePermission('reports:read')` in api/src/index.ts. That key
 *    covers boss/finance/manager (manager is own_store; see permissions.ts
 *    D4-mgr-fix note).
 *
 * 2. Scope derivation. Identical to D4/revenue — boss/finance honour the
 *    explicit `?storeId=` (null = aggregate across every store), manager
 *    falls back to `user.storeId` when the query param is absent. The
 *    rbac middleware already rejected cross-store manager calls, so any
 *    `?storeId=X` that survives to the handler is already scope-safe.
 *
 * 3. Path B employee-scope. When `effectiveStoreId` is set we include
 *    only orders whose `store_id = ?` in the aggregate. This is the
 *    RIGHT scope boundary for per-employee revenue — an employee is
 *    credited with whichever store they rang the order in, regardless
 *    of their own `home_store_id` (which we know is unreliable,
 *    per the P5-C2 bug-fix on /api/employees).
 *
 * 4. Commission calc. The schema has `emp_employees.commission_bp`
 *    (basis points; 600 = 6%). Per the contract, when a commission
 *    rule is not defined for an employee we fall back to a sensible
 *    default — 0 bp (0%). We flag this in code with `TODO(P5-D1)`
 *    because P5-D1 (payroll engine) owns the real tiered/VIP bonus
 *    rules. This endpoint just surfaces `commission = net_revenue *
 *    bp / 10000` so the UI has something plausible to show.
 *
 * 5. Attendance. `emp_attendance` table exists in schema (Phase 3 stub)
 *    but the ingest has not backfilled it yet. We query it anyway —
 *    the response gracefully returns zeros on empty tables. A TODO
 *    comment flags that the B4/B5 attendance ingest needs to come
 *    online before this is truly useful.
 *
 * 6. Bigint-as-string. Same as D4 revenue — SUM(net_cents) can exceed
 *    2^53 on long date ranges × big operations. We stringify.
 *
 * 7. Simple KV-cache with 60s TTL. Same shape as D4. Reports are more
 *    expensive than list queries (GROUP BY + JOIN) so the cache is
 *    meaningful.
 */

import type { Context } from "hono";
import type { Env } from "../types";
import { makeCacheKey } from "../lib/cache-key";
import type { RbacVariables } from "../middleware/rbac";

// ── Shared helpers ─────────────────────────────────────────────────────

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
function isValidDate(s: string): boolean {
  return DATE_RE.test(s);
}

/**
 * Resolve the effective storeId filter per the caller's role.
 *
 *   boss/finance → param verbatim (null = aggregate across every store)
 *   anyone else  → param ?? JWT storeId (null stays null — that's a
 *                  manager with no store attached, shouldn't happen in
 *                  production but we don't enforce here)
 */
function resolveEffectiveStoreId(
  role: string,
  paramStoreId: string | null,
  userStoreId: string | null | undefined
): string | null {
  if (role === "boss" || role === "finance") return paramStoreId;
  return paramStoreId ?? userStoreId ?? null;
}

// ── Performance ────────────────────────────────────────────────────────

export interface PerformanceRow {
  /** emp_employees.id */
  staff_id: string;
  staff_name: string;
  store_id: string | null;
  store_name: string | null;
  title: string | null;
  /** revenue in cents (bigint-as-string) */
  revenue_cents: string;
  /** non-refund order count (cashier or operator) */
  order_count: number;
  /** revenue_cents / order_count (0 if no orders) */
  avg_ticket_cents: string;
  /** commission = revenue_cents * commission_bp / 10000 — TODO(P5-D1) */
  commission_cents: string;
  rank: number;
}

export interface PerformanceResponse {
  from: string;
  to: string;
  store_id: string | null;
  rows: PerformanceRow[];
}

export interface PerformanceFilters {
  from: string;
  to: string;
  storeId?: string | null;
}

/**
 * Core aggregation. We attribute revenue to an employee via
 * `txn_orders.operator_id` first (since that's who performed the
 * service), falling back to `cashier_id` when operator_id is null.
 * This matches how the mrrj dataset labels service attribution.
 */
export async function computePerformance(
  db: D1Database,
  filters: PerformanceFilters
): Promise<PerformanceResponse> {
  if (!isValidDate(filters.from)) throw new Error("INVALID_FROM");
  if (!isValidDate(filters.to)) throw new Error("INVALID_TO");
  if (filters.from > filters.to) throw new Error("FROM_AFTER_TO");

  const storeId =
    filters.storeId && filters.storeId.trim().length > 0
      ? filters.storeId.trim()
      : null;

  const bindings: unknown[] = [filters.from, filters.to];
  let storeClause = "";
  if (storeId) {
    storeClause = "AND o.store_id = ?";
    bindings.push(storeId);
  }

  // Join txn_orders → emp_employees on the operator-first fallback.
  // COALESCE puts operator_id ahead of cashier_id so we credit the person
  // who actually did the work. Orders with neither attributable are dropped.
  const sql = `
    SELECT
      e.id                        AS staff_id,
      e.display_name              AS staff_name,
      e.post                      AS title,
      e.commission_bp             AS commission_bp,
      e.home_store_id             AS home_store_id,
      COALESCE(
        (SELECT ur.scope_store_id
           FROM sys_users u
           INNER JOIN sys_user_roles ur ON ur.user_id = u.id
          WHERE u.employee_id = e.id
            AND ur.scope_store_id IS NOT NULL
          LIMIT 1),
        (SELECT a.store_id
           FROM emp_store_assignments a
          WHERE a.employee_id = e.id
            AND a.ended_at IS NULL
          ORDER BY a.started_at DESC
          LIMIT 1),
        e.home_store_id
      )                           AS effective_store_id,
      (SELECT s.display_name FROM org_stores s
        WHERE s.id = COALESCE(
          (SELECT ur.scope_store_id
             FROM sys_users u
             INNER JOIN sys_user_roles ur ON ur.user_id = u.id
            WHERE u.employee_id = e.id
              AND ur.scope_store_id IS NOT NULL
            LIMIT 1),
          (SELECT a.store_id
             FROM emp_store_assignments a
            WHERE a.employee_id = e.id
              AND a.ended_at IS NULL
            ORDER BY a.started_at DESC
            LIMIT 1),
          e.home_store_id
        )
      )                           AS store_name,
      COALESCE(SUM(CASE WHEN o.is_refund = 0 THEN o.net_cents ELSE 0 END), 0) AS revenue_cents,
      COALESCE(SUM(CASE WHEN o.is_refund = 0 THEN 1 ELSE 0 END), 0)           AS order_count
    FROM emp_employees e
    LEFT JOIN txn_orders o
      ON COALESCE(o.operator_id, o.cashier_id) = e.id
     AND o.business_date BETWEEN ? AND ?
     AND o.status = 'posted'
     AND o.kind IN ('consume','topup','open_card','package_sale','voucher')
     ${storeClause}
    GROUP BY e.id, e.display_name, e.post, e.commission_bp, e.home_store_id
    HAVING revenue_cents > 0 OR order_count > 0
    ORDER BY revenue_cents DESC, e.display_name ASC
  `;

  const res = await db
    .prepare(sql)
    .bind(...bindings)
    .all<{
      staff_id: string;
      staff_name: string;
      title: string | null;
      commission_bp: number | null;
      home_store_id: string | null;
      effective_store_id: string | null;
      store_name: string | null;
      revenue_cents: number;
      order_count: number;
    }>();

  // Second pass: apply scope filter on the resolved store (Path B). This
  // runs in the app layer because the WHERE above only filters the
  // txn_orders side — an employee with 0 orders in the window still
  // shows up as a zero-row in the HAVING-dropped set, so we need to
  // filter the final result list when a scope is active.
  const raw = res.results ?? [];
  const filtered = storeId
    ? raw.filter((r) => r.effective_store_id === storeId)
    : raw;

  const rows: PerformanceRow[] = filtered.map((r, idx) => {
    const revenue = BigInt(r.revenue_cents ?? 0);
    const orders = Number(r.order_count ?? 0);
    const avg = orders > 0 ? revenue / BigInt(orders) : 0n;
    // TODO(P5-D1): commission_bp is a legacy column; real payroll uses
    // tiered / VIP / performance-bonus rules. For this report we use
    // the flat-bp fallback so the UI has a plausible number.
    const bp = BigInt(r.commission_bp ?? 0);
    const commission = (revenue * bp) / 10000n;
    return {
      staff_id: r.staff_id,
      staff_name: r.staff_name,
      store_id: r.effective_store_id,
      store_name: r.store_name,
      title: r.title,
      revenue_cents: String(revenue),
      order_count: orders,
      avg_ticket_cents: String(avg),
      commission_cents: String(commission),
      rank: idx + 1
    };
  });

  return {
    from: filters.from,
    to: filters.to,
    store_id: storeId,
    rows
  };
}

export async function handlePerformance(
  c: Context<{ Bindings: Env; Variables: RbacVariables }>
): Promise<Response> {
  const user = c.get("user");
  const role = c.req.header("x-user-role") || user?.role || "anonymous";

  const from = c.req.query("from") ?? "";
  const to = c.req.query("to") ?? "";
  const storeIdParam = c.req.query("storeId") ?? null;

  if (!isValidDate(from)) return c.json({ ok: false, error: "INVALID_FROM" }, 400);
  if (!isValidDate(to)) return c.json({ ok: false, error: "INVALID_TO" }, 400);
  if (from > to) return c.json({ ok: false, error: "FROM_AFTER_TO" }, 400);

  const effectiveStoreId = resolveEffectiveStoreId(
    role,
    storeIdParam,
    user?.storeId
  );

  const bypass = c.req.query("bypass") === "1";
  const cacheScope = effectiveStoreId ?? "*";
  const cacheKey = await makeCacheKey({
    resource: "reports-staff-performance",
    role,
    scope: cacheScope,
    params: { from, to, storeId: effectiveStoreId }
  });

  if (!bypass && c.env.CACHE) {
    try {
      const cached = await c.env.CACHE.get(cacheKey);
      if (cached) {
        return c.json(JSON.parse(cached), 200, { "x-cache": "HIT" });
      }
    } catch (e) {
      console.warn("reports-staff-performance cache parse failed", e);
    }
  }

  const body = await computePerformance(c.env.DB, {
    from,
    to,
    storeId: effectiveStoreId
  });

  if (c.env.CACHE) {
    c.executionCtx.waitUntil(
      c.env.CACHE
        .put(cacheKey, JSON.stringify(body), { expirationTtl: 60 })
        .catch((e) =>
          console.warn("reports-staff-performance cache put failed", e)
        )
    );
  }

  return c.json(body, 200, { "x-cache": bypass ? "BYPASS" : "MISS" });
}

// ── Commission ─────────────────────────────────────────────────────────

export interface CommissionRow {
  staff_id: string;
  staff_name: string;
  store_id: string | null;
  store_name: string | null;
  title: string | null;
  /** flat rate from emp_employees.commission_bp (basis points → percent) */
  commission_rate_pct: number;
  revenue_cents: string;
  commission_cents: string;
}

export interface CommissionResponse {
  from: string;
  to: string;
  store_id: string | null;
  rows: CommissionRow[];
}

export interface CommissionFilters {
  from: string;
  to: string;
  storeId?: string | null;
  employeeId?: string | null;
}

export async function computeCommission(
  db: D1Database,
  filters: CommissionFilters
): Promise<CommissionResponse> {
  if (!isValidDate(filters.from)) throw new Error("INVALID_FROM");
  if (!isValidDate(filters.to)) throw new Error("INVALID_TO");
  if (filters.from > filters.to) throw new Error("FROM_AFTER_TO");

  const storeId =
    filters.storeId && filters.storeId.trim().length > 0
      ? filters.storeId.trim()
      : null;
  const employeeId =
    filters.employeeId && filters.employeeId.trim().length > 0
      ? filters.employeeId.trim()
      : null;

  const bindings: unknown[] = [filters.from, filters.to];
  let storeClause = "";
  if (storeId) {
    storeClause = "AND o.store_id = ?";
    bindings.push(storeId);
  }
  let employeeClause = "";
  if (employeeId) {
    employeeClause = "AND e.id = ?";
  }

  // Same operator-first attribution as performance. We return both
  // revenue and the commission_bp so the UI can render rate + amount.
  // TODO(P5-D1): real commission = tiered + VIP bonus + perf bonus; this
  // is the flat-bp stopgap.
  const sql = `
    SELECT
      e.id                   AS staff_id,
      e.display_name         AS staff_name,
      e.post                 AS title,
      e.commission_bp        AS commission_bp,
      COALESCE(
        (SELECT ur.scope_store_id
           FROM sys_users u
           INNER JOIN sys_user_roles ur ON ur.user_id = u.id
          WHERE u.employee_id = e.id
            AND ur.scope_store_id IS NOT NULL
          LIMIT 1),
        (SELECT a.store_id
           FROM emp_store_assignments a
          WHERE a.employee_id = e.id
            AND a.ended_at IS NULL
          ORDER BY a.started_at DESC
          LIMIT 1),
        e.home_store_id
      )                      AS effective_store_id,
      (SELECT s.display_name FROM org_stores s
        WHERE s.id = COALESCE(
          (SELECT ur.scope_store_id
             FROM sys_users u
             INNER JOIN sys_user_roles ur ON ur.user_id = u.id
            WHERE u.employee_id = e.id
              AND ur.scope_store_id IS NOT NULL
            LIMIT 1),
          (SELECT a.store_id
             FROM emp_store_assignments a
            WHERE a.employee_id = e.id
              AND a.ended_at IS NULL
            ORDER BY a.started_at DESC
            LIMIT 1),
          e.home_store_id
        )
      )                      AS store_name,
      COALESCE(SUM(CASE WHEN o.is_refund = 0 THEN o.net_cents ELSE 0 END), 0) AS revenue_cents
    FROM emp_employees e
    LEFT JOIN txn_orders o
      ON COALESCE(o.operator_id, o.cashier_id) = e.id
     AND o.business_date BETWEEN ? AND ?
     AND o.status = 'posted'
     AND o.kind IN ('consume','topup','open_card','package_sale','voucher')
     ${storeClause}
    WHERE 1=1
     ${employeeClause}
    GROUP BY e.id, e.display_name, e.post, e.commission_bp, e.home_store_id
    HAVING revenue_cents > 0 OR ? = 1
    ORDER BY revenue_cents DESC, e.display_name ASC
  `;

  if (employeeId) {
    bindings.push(employeeId);
  }
  // Trailing `? = 1` lets us preserve zero-row employees when a specific
  // employee is asked for (the caller probably wants to see the zero).
  bindings.push(employeeId ? 1 : 0);

  const res = await db
    .prepare(sql)
    .bind(...bindings)
    .all<{
      staff_id: string;
      staff_name: string;
      title: string | null;
      commission_bp: number | null;
      effective_store_id: string | null;
      store_name: string | null;
      revenue_cents: number;
    }>();

  const raw = res.results ?? [];
  const filtered = storeId
    ? raw.filter((r) => r.effective_store_id === storeId)
    : raw;

  const rows: CommissionRow[] = filtered.map((r) => {
    const bp = BigInt(r.commission_bp ?? 0);
    const revenue = BigInt(r.revenue_cents ?? 0);
    const commission = (revenue * bp) / 10000n;
    const ratePct = Number((r.commission_bp ?? 0) / 100);
    return {
      staff_id: r.staff_id,
      staff_name: r.staff_name,
      store_id: r.effective_store_id,
      store_name: r.store_name,
      title: r.title,
      commission_rate_pct: ratePct,
      revenue_cents: String(revenue),
      commission_cents: String(commission)
    };
  });

  return {
    from: filters.from,
    to: filters.to,
    store_id: storeId,
    rows
  };
}

export async function handleCommission(
  c: Context<{ Bindings: Env; Variables: RbacVariables }>
): Promise<Response> {
  const user = c.get("user");
  const role = c.req.header("x-user-role") || user?.role || "anonymous";

  const from = c.req.query("from") ?? "";
  const to = c.req.query("to") ?? "";
  const storeIdParam = c.req.query("storeId") ?? null;
  const employeeId = c.req.query("employeeId") ?? null;

  if (!isValidDate(from)) return c.json({ ok: false, error: "INVALID_FROM" }, 400);
  if (!isValidDate(to)) return c.json({ ok: false, error: "INVALID_TO" }, 400);
  if (from > to) return c.json({ ok: false, error: "FROM_AFTER_TO" }, 400);

  const effectiveStoreId = resolveEffectiveStoreId(
    role,
    storeIdParam,
    user?.storeId
  );

  const bypass = c.req.query("bypass") === "1";
  const cacheScope = effectiveStoreId ?? "*";
  const cacheKey = await makeCacheKey({
    resource: "reports-staff-commission",
    role,
    scope: cacheScope,
    params: { from, to, storeId: effectiveStoreId, employeeId }
  });

  if (!bypass && c.env.CACHE) {
    try {
      const cached = await c.env.CACHE.get(cacheKey);
      if (cached) {
        return c.json(JSON.parse(cached), 200, { "x-cache": "HIT" });
      }
    } catch (e) {
      console.warn("reports-staff-commission cache parse failed", e);
    }
  }

  const body = await computeCommission(c.env.DB, {
    from,
    to,
    storeId: effectiveStoreId,
    employeeId
  });

  if (c.env.CACHE) {
    c.executionCtx.waitUntil(
      c.env.CACHE
        .put(cacheKey, JSON.stringify(body), { expirationTtl: 60 })
        .catch((e) =>
          console.warn("reports-staff-commission cache put failed", e)
        )
    );
  }

  return c.json(body, 200, { "x-cache": bypass ? "BYPASS" : "MISS" });
}

// ── Attendance ─────────────────────────────────────────────────────────

export interface AttendanceRow {
  staff_id: string;
  staff_name: string;
  store_id: string | null;
  store_name: string | null;
  title: string | null;
  present_days: number;
  late_days: number;
  absent_days: number;
  late_minutes_total: number;
  deduction_cents: number;
}

export interface AttendanceResponse {
  from: string;
  to: string;
  store_id: string | null;
  rows: AttendanceRow[];
  /** True when emp_attendance has ZERO rows in the period — lets the UI
   *  render a "no data yet" banner instead of a misleading all-zero table. */
  empty_source: boolean;
}

export interface AttendanceFilters {
  from: string;
  to: string;
  storeId?: string | null;
}

export async function computeAttendance(
  db: D1Database,
  filters: AttendanceFilters
): Promise<AttendanceResponse> {
  if (!isValidDate(filters.from)) throw new Error("INVALID_FROM");
  if (!isValidDate(filters.to)) throw new Error("INVALID_TO");
  if (filters.from > filters.to) throw new Error("FROM_AFTER_TO");

  const storeId =
    filters.storeId && filters.storeId.trim().length > 0
      ? filters.storeId.trim()
      : null;

  // TODO(P5-C2): the `emp_attendance` table is a Phase-3 stub in schema.sql
  // and the ingest does not yet populate it from WeCom/QR events. Until
  // that pipeline lands this query returns zero rows. We still keep the
  // route live so the UI wiring doesn't break when data flows — and we
  // surface `empty_source=true` so the UI can render a "data not yet
  // available" banner instead of an all-zeros table that looks like
  // everyone skipped work.

  // Prepare count query — cheap pre-check so we can flag empty_source.
  const probeSql = `
    SELECT COUNT(*) AS n
      FROM emp_attendance
     WHERE date BETWEEN ? AND ?
       ${storeId ? "AND store_id = ?" : ""}
  `;
  const probeBindings: unknown[] = [filters.from, filters.to];
  if (storeId) probeBindings.push(storeId);
  const probeRow = await db
    .prepare(probeSql)
    .bind(...probeBindings)
    .first<{ n: number }>();
  const emptySource = (probeRow?.n ?? 0) === 0;

  const bindings: unknown[] = [filters.from, filters.to];
  let storeClause = "";
  if (storeId) {
    storeClause = "AND att.store_id = ?";
    bindings.push(storeId);
  }

  const sql = `
    SELECT
      e.id                   AS staff_id,
      e.display_name         AS staff_name,
      e.post                 AS title,
      COALESCE(
        (SELECT ur.scope_store_id
           FROM sys_users u
           INNER JOIN sys_user_roles ur ON ur.user_id = u.id
          WHERE u.employee_id = e.id
            AND ur.scope_store_id IS NOT NULL
          LIMIT 1),
        (SELECT a2.store_id
           FROM emp_store_assignments a2
          WHERE a2.employee_id = e.id
            AND a2.ended_at IS NULL
          ORDER BY a2.started_at DESC
          LIMIT 1),
        e.home_store_id
      )                      AS effective_store_id,
      (SELECT s.display_name FROM org_stores s
        WHERE s.id = COALESCE(
          (SELECT ur.scope_store_id
             FROM sys_users u
             INNER JOIN sys_user_roles ur ON ur.user_id = u.id
            WHERE u.employee_id = e.id
              AND ur.scope_store_id IS NOT NULL
            LIMIT 1),
          (SELECT a2.store_id
             FROM emp_store_assignments a2
            WHERE a2.employee_id = e.id
              AND a2.ended_at IS NULL
            ORDER BY a2.started_at DESC
            LIMIT 1),
          e.home_store_id
        )
      )                      AS store_name,
      COALESCE(COUNT(CASE WHEN att.clock_in IS NOT NULL THEN 1 END), 0) AS present_days,
      COALESCE(COUNT(CASE WHEN att.minutes_late > 0 THEN 1 END), 0)      AS late_days,
      COALESCE(SUM(att.minutes_late), 0)                                  AS late_minutes_total,
      COALESCE(SUM(att.deduction_cents), 0)                               AS deduction_cents
    FROM emp_employees e
    LEFT JOIN emp_attendance att
      ON att.employee_id = e.id
     AND att.date BETWEEN ? AND ?
     ${storeClause}
    GROUP BY e.id, e.display_name, e.post, e.home_store_id
    HAVING present_days > 0 OR ${emptySource ? "1" : "0"} = 1
    ORDER BY e.display_name ASC
  `;

  const res = await db
    .prepare(sql)
    .bind(...bindings)
    .all<{
      staff_id: string;
      staff_name: string;
      title: string | null;
      effective_store_id: string | null;
      store_name: string | null;
      present_days: number;
      late_days: number;
      late_minutes_total: number;
      deduction_cents: number;
    }>();

  const raw = res.results ?? [];
  const filtered = storeId
    ? raw.filter((r) => r.effective_store_id === storeId)
    : raw;

  const rows: AttendanceRow[] = filtered.map((r) => ({
    staff_id: r.staff_id,
    staff_name: r.staff_name,
    store_id: r.effective_store_id,
    store_name: r.store_name,
    title: r.title,
    present_days: Number(r.present_days ?? 0),
    late_days: Number(r.late_days ?? 0),
    // absent_days = (work_days_in_range - present_days) — we don't have
    // a true work-day calendar so we just emit 0 here. When the ingest
    // lands it can populate this from the actual schedule.
    absent_days: 0,
    late_minutes_total: Number(r.late_minutes_total ?? 0),
    deduction_cents: Number(r.deduction_cents ?? 0)
  }));

  return {
    from: filters.from,
    to: filters.to,
    store_id: storeId,
    rows,
    empty_source: emptySource
  };
}

export async function handleAttendance(
  c: Context<{ Bindings: Env; Variables: RbacVariables }>
): Promise<Response> {
  const user = c.get("user");
  const role = c.req.header("x-user-role") || user?.role || "anonymous";

  const from = c.req.query("from") ?? "";
  const to = c.req.query("to") ?? "";
  const storeIdParam = c.req.query("storeId") ?? null;

  if (!isValidDate(from)) return c.json({ ok: false, error: "INVALID_FROM" }, 400);
  if (!isValidDate(to)) return c.json({ ok: false, error: "INVALID_TO" }, 400);
  if (from > to) return c.json({ ok: false, error: "FROM_AFTER_TO" }, 400);

  const effectiveStoreId = resolveEffectiveStoreId(
    role,
    storeIdParam,
    user?.storeId
  );

  const bypass = c.req.query("bypass") === "1";
  const cacheScope = effectiveStoreId ?? "*";
  const cacheKey = await makeCacheKey({
    resource: "reports-staff-attendance",
    role,
    scope: cacheScope,
    params: { from, to, storeId: effectiveStoreId }
  });

  if (!bypass && c.env.CACHE) {
    try {
      const cached = await c.env.CACHE.get(cacheKey);
      if (cached) {
        return c.json(JSON.parse(cached), 200, { "x-cache": "HIT" });
      }
    } catch (e) {
      console.warn("reports-staff-attendance cache parse failed", e);
    }
  }

  const body = await computeAttendance(c.env.DB, {
    from,
    to,
    storeId: effectiveStoreId
  });

  if (c.env.CACHE) {
    c.executionCtx.waitUntil(
      c.env.CACHE
        .put(cacheKey, JSON.stringify(body), { expirationTtl: 60 })
        .catch((e) =>
          console.warn("reports-staff-attendance cache put failed", e)
        )
    );
  }

  return c.json(body, 200, { "x-cache": bypass ? "BYPASS" : "MISS" });
}
