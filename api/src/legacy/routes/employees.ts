/**
 * D5 · `GET /api/employees` — employee list + search endpoint.
 *
 * Response shape (per contract D5):
 *   {
 *     total: number,
 *     page:  number,
 *     limit: number,
 *     items: Array<{
 *       id: string, code: string|null, name: string,
 *       phone: string|null, store_id: string|null,
 *       title: string|null, status: string,
 *       hire_date: string|null,
 *       needs_review: 0|1,                    // ghost flag from S1a
 *       source: string|null                   // 'master' | 'order_derived'
 *     }>
 *   }
 *
 * Design notes (D5 — inherits D2 verbatim):
 *
 * 1. Search (`q`) — single string that matches EITHER name substring (NOCASE
 *    on `display_name`) OR code prefix (`legacy_id`) OR phone-digit prefix. We
 *    extract the digit run once so `"+65 9123"` and `"9123"` hit the same
 *    phone-prefix path, identical to members.ts. Phone storage is E.164 so
 *    the compare normalises away `+` / spaces / dashes.
 *
 * 2. RBAC scope — `employees:read` is `own_store` per permissions.ts (C8-B
 *    already added this key). The rbac middleware has already matched any
 *    explicit `storeId` to the caller's scope; when absent AND the caller is
 *    not boss we fall back to the caller's own storeId. Boss gets `scope='*'`
 *    in the cache-key helper.
 *
 *    P5-C2 BUG-FIX — **Path B scope binding**. Previously the scope filter
 *    was a bare `home_store_id = ?` predicate, which over-filtered because
 *    the ingest pipeline defaulted every employee's `home_store_id` to the
 *    first default store (`new gen101`), regardless of where they actually
 *    work. Manager jingli (scope=Callista Studio) would then see 0 employees
 *    because nobody's home_store_id pointed at Callista Studio.
 *
 *    The fix widens the predicate so an employee matches the scope when ANY
 *    of the following 3 binding paths resolve to the target store:
 *      (a) `e.home_store_id = ?` (legacy direct)
 *      (b) `sys_users.employee_id = e.id AND sys_user_roles.scope_store_id = ?`
 *          (the staff has a login whose role is scoped to that store)
 *      (c) `EXISTS (emp_store_assignments WHERE employee_id = e.id
 *           AND store_id = ? AND ended_at IS NULL)` (explicit active posting)
 *    Without this fix P5-C2 leaves the staff-page permanently empty for
 *    managers — the contract explicitly calls this out as the scope-leak
 *    inverse ("manager sees 0 despite employees bound to her store").
 *
 * 3. Pagination — 1-based `page`, default 20 rows, cap at 100. `total` is a
 *    second query over the same WHERE so the UI can render a correct `/ N`.
 *
 * 4. **`needs_review` (S1a ghost flag)** — the `emp_employees` table has a
 *    `needs_review INTEGER NOT NULL DEFAULT 0` column added by S1a, set to
 *    `1` when the row was derived from order names (placeholder rows like
 *    `'店长'` / `'1'`) rather than a real HR record. Supported filter modes:
 *      - `needsReview=true`  → only ghosts  (WHERE needs_review = 1)
 *      - `needsReview=false` → only real    (WHERE needs_review = 0)
 *      - unset               → no filter    (both — caller decides in UI)
 *    **We do NOT default-hide ghosts on this route**. The contract bullet
 *    mentions a default-hide semantic but the AC table explicitly asks for a
 *    "needs review" toggle in the UI that surfaces them — delegating the
 *    default to the web layer keeps the route composable (finance pages that
 *    want to audit ghosts can pass `needsReview=true` directly).
 *
 * 5. `status` filter — accepts `'active'` | `'inactive'` | `'resigned'` |
 *    `'dismissed'` | `'archived'` | `'ghost'`. `'ghost'` is a virtual value
 *    that short-circuits to `needs_review = 1` and ignores the underlying
 *    status column so callers can use a single chip group. `'inactive'` is
 *    an alias for anything not-active (`status != 'active'`).
 *
 * 6. `source` derivation — there is no physical `source` column on
 *    `emp_employees` today. We derive it deterministically:
 *      - `needs_review = 1`        → `'order_derived'`
 *      - `legacy_id IS NOT NULL`   → `'master'`      (came from mrrj HR dump)
 *      - else                      → `null`         (new row, pre-sync)
 *    This matches the "HR payroll fields out of scope — defer to B3"
 *    deviation note (no new columns).
 *
 * 7. `title` — mapped from `emp_employees.post` (`'经理'` / `'发型师'` /
 *    `'assistant'` / `'cashier'` per schema). The contract asks for `title`
 *    as the wire name; `post` is the column — we alias in the SELECT.
 *
 * 8. KV cache — 60s TTL via shared `makeCacheKey`. Key partitions on role +
 *    scope (storeId or '*') + hash(q + page + limit + storeId + status +
 *    needsReview). `?bypass=1` short-circuits; HIT/MISS/BYPASS is emitted as
 *    `x-cache` for observability (matches D1/D2).
 */

import type { Context } from "hono";
import type { Env } from "../types";
import { makeCacheKey } from "../lib/cache-key";
import type { RbacVariables } from "../middleware/rbac";

/** Output row shape — all fields nullable except id/name/status/needs_review. */
export interface EmployeeRow {
  id: string;
  code: string | null;
  name: string;
  phone: string | null;
  store_id: string | null;
  title: string | null;
  status: string;
  hire_date: string | null;
  needs_review: 0 | 1;
  source: string | null;
}

export interface EmployeesResponse {
  total: number;
  page: number;
  limit: number;
  items: EmployeeRow[];
}

export interface EmployeesFilters {
  /** Raw user search string — matched against name / code / phone. */
  q?: string | null;
  /** 1-based page. Default 1. Values < 1 are coerced to 1. */
  page?: number | null;
  /** Rows per page. Default 20. Max 100. */
  limit?: number | null;
  /**
   * Scope filter. `null` → boss (or global) view — no store filter.
   * Otherwise an exact match against `emp_employees.home_store_id`.
   */
  storeId?: string | null;
  /**
   * Status filter. One of 'active' / 'inactive' / 'resigned' / 'dismissed' /
   * 'archived' / 'ghost'. `'ghost'` and `'inactive'` are virtual values — see
   * design note 5.
   */
  status?: string | null;
  /**
   * Ghost-employee filter (S1a `needs_review` column).
   *   - `true`  → only rows where needs_review = 1.
   *   - `false` → only rows where needs_review = 0.
   *   - `null` / undefined → no filter (caller UI decides).
   */
  needsReview?: boolean | null;
}

/**
 * Normalise pagination + search inputs. Pulled out so `computeEmployees`
 * stays pure and tests can hit the same clamping.
 */
function normaliseFilters(filters: EmployeesFilters): {
  q: string | null;
  qDigits: string | null;
  page: number;
  limit: number;
  storeId: string | null;
  status: string | null;
  needsReview: boolean | null;
} {
  const qRaw = (filters.q ?? "").trim();
  const q = qRaw.length > 0 ? qRaw : null;
  const qDigits = q ? q.replace(/\D/g, "") || null : null;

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

  const status =
    filters.status && filters.status.trim().length > 0
      ? filters.status.trim()
      : null;

  const needsReview =
    filters.needsReview === true || filters.needsReview === false
      ? filters.needsReview
      : null;

  return { q, qDigits, page, limit, storeId, status, needsReview };
}

/**
 * Core list query. Exported so the unit test can hit it directly against a
 * better-sqlite3 D1 surrogate (see api/test/unit/employees.test.ts).
 *
 * `db` must satisfy the minimal Cloudflare `D1Database` surface:
 *   - `prepare(sql).bind(...).first<T>()`
 *   - `prepare(sql).bind(...).all<T>()` → `{ results: T[] }`
 */
export async function computeEmployees(
  db: D1Database,
  filters: EmployeesFilters
): Promise<EmployeesResponse> {
  const { q, qDigits, page, limit, storeId, status, needsReview } =
    normaliseFilters(filters);
  const offset = (page - 1) * limit;

  // WHERE fragment assembled once so count + list stay in sync.
  const where: string[] = [];
  const bindings: unknown[] = [];

  if (storeId) {
    // P5-C2 BUG-FIX — Path B binding. See top-of-file design note 2.
    // Employee "belongs to" a store if ANY of:
    //   (a) home_store_id is that store (legacy, often wrong post-ingest)
    //   (b) the employee has a sys_users row whose sys_user_roles.scope_store_id
    //       equals that store (the role-based scope binding)
    //   (c) an active emp_store_assignments row for that store (explicit posting)
    // The 3 paths OR together so we never miss a legitimately-scoped employee.
    where.push(
      `(
        e.home_store_id = ?
        OR EXISTS (
          SELECT 1 FROM sys_users u
            INNER JOIN sys_user_roles ur ON ur.user_id = u.id
           WHERE u.employee_id = e.id
             AND ur.scope_store_id = ?
        )
        OR EXISTS (
          SELECT 1 FROM emp_store_assignments a
           WHERE a.employee_id = e.id
             AND a.store_id = ?
             AND a.ended_at IS NULL
        )
      )`
    );
    bindings.push(storeId, storeId, storeId);
  }

  // Status handling — see design note 5.
  if (status) {
    if (status === "ghost") {
      where.push("e.needs_review = 1");
    } else if (status === "inactive") {
      where.push("e.status != 'active'");
    } else {
      where.push("e.status = ?");
      bindings.push(status);
    }
  }

  // Explicit `needsReview` filter wins over the ghost-status shortcut because
  // a caller that sent both is presumably building an explicit query.
  if (needsReview === true) {
    where.push("e.needs_review = 1");
  } else if (needsReview === false) {
    where.push("e.needs_review = 0");
  }

  if (q) {
    const orParts: string[] = [];

    // Name substring — NOCASE collation is declared on display_name.
    orParts.push("e.display_name LIKE ?");
    bindings.push(`%${q}%`);

    // Code prefix — legacy_id is the mrrj employee number (E001 etc).
    orParts.push("e.legacy_id LIKE ?");
    bindings.push(`${q}%`);

    // Also allow id prefix for direct CLI lookups.
    orParts.push("e.id LIKE ?");
    bindings.push(`${q}%`);

    if (qDigits) {
      orParts.push(
        "REPLACE(REPLACE(REPLACE(COALESCE(e.phone_e164, ''), '+', ''), ' ', ''), '-', '') LIKE ?"
      );
      bindings.push(`${qDigits}%`);
    }

    where.push(`(${orParts.join(" OR ")})`);
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";

  // Count — same WHERE, no LIMIT.
  const countSql = `SELECT count(*) AS n FROM emp_employees e ${whereSql}`;
  const countRow = await db
    .prepare(countSql)
    .bind(...bindings)
    .first<{ n: number }>();
  const total = countRow?.n ?? 0;

  // List — order by display_name ASC for deterministic pagination. id ASC as
  // tiebreaker for stable paging when many rows share a name.
  //
  // P5-C2 — the `store_id` output column resolves via the same Path B chain
  // (role-scope binding → active assignment → home_store_id) so the UI shows
  // the employee's actual working store rather than the often-wrong default
  // `home_store_id`. Subquery scalars are correlated per-row; SQLite handles
  // them on the current page-size (<=100 rows) well within the CPU budget.
  const listSql = `
    SELECT
      e.id                AS id,
      e.legacy_id         AS code,
      e.display_name      AS name,
      e.phone_e164        AS phone,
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
      )                   AS store_id,
      e.post              AS title,
      e.status            AS status,
      e.hire_date         AS hire_date,
      e.needs_review      AS needs_review,
      e.legacy_id         AS _source_legacy_id
    FROM emp_employees e
    ${whereSql}
    ORDER BY e.display_name ASC, e.id ASC
    LIMIT ? OFFSET ?
  `;

  const listRes = await db
    .prepare(listSql)
    .bind(...bindings, limit, offset)
    .all<{
      id: string;
      code: string | null;
      name: string | null;
      phone: string | null;
      store_id: string | null;
      title: string | null;
      status: string;
      hire_date: string | null;
      needs_review: number;
      _source_legacy_id: string | null;
    }>();

  const items: EmployeeRow[] = (listRes.results ?? []).map((r) => {
    const needsReviewFlag: 0 | 1 = r.needs_review === 1 ? 1 : 0;
    // Derived source column — see design note 6.
    let source: string | null = null;
    if (needsReviewFlag === 1) {
      source = "order_derived";
    } else if (r._source_legacy_id) {
      source = "master";
    }
    return {
      id: r.id,
      code: r.code ?? null,
      name: r.name ?? "",
      phone: r.phone ?? null,
      store_id: r.store_id ?? null,
      title: r.title ?? null,
      status: r.status,
      hire_date: r.hire_date ?? null,
      needs_review: needsReviewFlag,
      source
    };
  });

  return { total, page, limit, items };
}

/**
 * Hono handler. Auth + scope pre-checked by
 * `requirePermission('employees:read')` middleware mounted at the route (see
 * api/src/index.ts). Here we only:
 *
 *   1. Parse + clamp query params.
 *   2. Derive effective `storeId` from query param or caller's own JWT scope
 *      when param absent and caller isn't boss.
 *   3. Read-through KV cache with 60s TTL.
 */
export async function handleEmployees(
  c: Context<{ Bindings: Env; Variables: RbacVariables }>
): Promise<Response> {
  const user = c.get("user");
  const role = c.req.header("x-user-role") || user?.role || "anonymous";

  const q = c.req.query("q") ?? null;
  const page = Number(c.req.query("page") ?? "1");
  const limit = Number(c.req.query("limit") ?? "20");
  const storeIdParam = c.req.query("storeId") ?? null;
  const statusParam = c.req.query("status") ?? null;

  // needsReview accepts '1'/'0'/'true'/'false'/unset — anything else is ignored.
  const nrRaw = c.req.query("needsReview");
  let needsReview: boolean | null = null;
  if (nrRaw === "1" || nrRaw === "true") needsReview = true;
  else if (nrRaw === "0" || nrRaw === "false") needsReview = false;

  // Effective scope — mirrors D2. Middleware already enforced that any
  // explicit storeId query param matches the caller's scope.
  let effectiveStoreId: string | null = null;
  if (storeIdParam) {
    effectiveStoreId = storeIdParam;
  } else if (user && user.role !== "boss" && user.storeId) {
    effectiveStoreId = user.storeId;
  }

  const bypass = c.req.query("bypass") === "1";
  const cacheScope = effectiveStoreId ?? "*";

  const cacheKey = await makeCacheKey({
    resource: "employees",
    role,
    scope: cacheScope,
    params: {
      q,
      page,
      limit,
      storeId: effectiveStoreId,
      status: statusParam,
      needsReview: needsReview === null ? null : needsReview ? "1" : "0"
    }
  });

  if (!bypass && c.env.CACHE) {
    try {
      const cached = await c.env.CACHE.get(cacheKey);
      if (cached) {
        const parsed = JSON.parse(cached) as EmployeesResponse;
        return c.json(parsed, 200, { "x-cache": "HIT" });
      }
    } catch (e) {
      console.warn("employees cache parse failed", e);
    }
  }

  const body = await computeEmployees(c.env.DB, {
    q,
    page,
    limit,
    storeId: effectiveStoreId,
    status: statusParam,
    needsReview
  });

  if (c.env.CACHE) {
    c.executionCtx.waitUntil(
      c.env.CACHE.put(cacheKey, JSON.stringify(body), {
        expirationTtl: 60
      }).catch((e) => console.warn("employees cache put failed", e))
    );
  }

  return c.json(body, 200, { "x-cache": bypass ? "BYPASS" : "MISS" });
}

// ─────────────────────────────────────────────────────────────────────
// P5-C2 · GET /api/employees/:id — single employee detail.
// ─────────────────────────────────────────────────────────────────────
//
// Design:
//   - Scope enforcement happens HERE (not the middleware) because the
//     :id-addressed route has no `?storeId=` for the middleware to
//     match against. The middleware passes role-gate (`employees:read`
//     allows boss/finance/manager), then the handler re-resolves the
//     employee's effective store via the same Path B chain and rejects
//     cross-store managers with 403 SCOPE_MISMATCH.
//   - Output is a superset of the list-row columns plus HR fields the
//     detail page surfaces (nationality, work_pass, monthly_base_cents,
//     commission_bp). Missing fields stay null — we don't invent data.
//   - 404 for unknown id — not a fake fallback row.

export interface EmployeeDetail {
  id: string;
  code: string | null;
  name: string;
  phone: string | null;
  store_id: string | null;
  title: string | null;
  status: string;
  hire_date: string | null;
  termination_date: string | null;
  nationality: string | null;
  work_pass: string | null;
  monthly_base_cents: number | null;
  commission_bp: number | null;
  levy_cents_monthly: number | null;
  needs_review: 0 | 1;
  source: string | null;
  has_login: 0 | 1;
  /** Effective store_id (Path B resolved). May equal home_store_id. */
  effective_store_id: string | null;
  /** Convenience: store name if resolvable, else null. */
  store_name: string | null;
}

/**
 * Single-row detail lookup. Exported for unit tests.
 *
 * Returns `null` when no row matches `id` so the handler can cleanly
 * emit a 404 body rather than an empty object.
 */
export async function computeEmployeeById(
  db: D1Database,
  id: string
): Promise<EmployeeDetail | null> {
  const sql = `
    SELECT
      e.id                AS id,
      e.legacy_id         AS code,
      e.display_name      AS name,
      e.phone_e164        AS phone,
      e.post              AS title,
      e.status            AS status,
      e.hire_date         AS hire_date,
      e.termination_date  AS termination_date,
      e.nationality       AS nationality,
      e.work_pass         AS work_pass,
      e.monthly_base_cents AS monthly_base_cents,
      e.commission_bp     AS commission_bp,
      e.levy_cents_monthly AS levy_cents_monthly,
      e.needs_review      AS needs_review,
      e.has_login         AS has_login,
      e.home_store_id     AS home_store_id,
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
      )                   AS effective_store_id,
      (SELECT display_name FROM org_stores s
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
      )                   AS store_name
    FROM emp_employees e
    WHERE e.id = ?
    LIMIT 1
  `;
  const row = await db
    .prepare(sql)
    .bind(id)
    .first<{
      id: string;
      code: string | null;
      name: string | null;
      phone: string | null;
      title: string | null;
      status: string;
      hire_date: string | null;
      termination_date: string | null;
      nationality: string | null;
      work_pass: string | null;
      monthly_base_cents: number | null;
      commission_bp: number | null;
      levy_cents_monthly: number | null;
      needs_review: number;
      has_login: number;
      home_store_id: string | null;
      effective_store_id: string | null;
      store_name: string | null;
    }>();

  if (!row) return null;

  const needsReviewFlag: 0 | 1 = row.needs_review === 1 ? 1 : 0;
  let source: string | null = null;
  if (needsReviewFlag === 1) source = "order_derived";
  else if (row.code) source = "master";

  return {
    id: row.id,
    code: row.code ?? null,
    name: row.name ?? "",
    phone: row.phone ?? null,
    // Back-compat: `store_id` mirrors the list-endpoint field and uses
    // Path B resolution.
    store_id: row.effective_store_id ?? row.home_store_id ?? null,
    title: row.title ?? null,
    status: row.status,
    hire_date: row.hire_date ?? null,
    termination_date: row.termination_date ?? null,
    nationality: row.nationality ?? null,
    work_pass: row.work_pass ?? null,
    monthly_base_cents: row.monthly_base_cents ?? null,
    commission_bp: row.commission_bp ?? null,
    levy_cents_monthly: row.levy_cents_monthly ?? null,
    needs_review: needsReviewFlag,
    source,
    has_login: row.has_login === 1 ? 1 : 0,
    effective_store_id: row.effective_store_id ?? null,
    store_name: row.store_name ?? null
  };
}

/**
 * Hono handler for GET /api/employees/:id.
 *
 * Middleware (`employees:read`) has already enforced the role gate
 * (boss/finance/manager). We do the scope check here by re-resolving
 * the employee's effective store and comparing against the caller's
 * JWT storeId when role !== 'boss'.
 */
export async function handleEmployeeById(
  c: Context<{ Bindings: Env; Variables: RbacVariables }>
): Promise<Response> {
  const id = c.req.param("id");
  if (!id) return c.json({ ok: false, error: "INVALID_ID" }, 400);

  const user = c.get("user");
  const role = c.req.header("x-user-role") || user?.role || "anonymous";

  const detail = await computeEmployeeById(c.env.DB, id);
  if (!detail) {
    return c.json({ ok: false, error: "NOT_FOUND" }, 404);
  }

  // Scope gate — boss/finance see any; manager limited to own store.
  if (role !== "boss" && role !== "finance") {
    const scope = user?.storeId ?? null;
    if (scope && detail.effective_store_id && scope !== detail.effective_store_id) {
      return c.json({ ok: false, error: "SCOPE_MISMATCH" }, 403);
    }
  }

  return c.json(detail, 200);
}
