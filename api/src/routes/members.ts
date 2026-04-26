/**
 * D2 · `GET /api/members` — member list + search endpoint.
 *
 * Response shape (per contract D2):
 *   {
 *     total: number,
 *     page:  number,
 *     limit: number,
 *     items: Array<{
 *       id: string, name: string, phone: string|null, nric_masked: string|null,
 *       tier: string|null, join_date: string|null, last_visit_date: string|null,
 *       total_spent_cents: string                                         // bigint-as-string
 *     }>
 *   }
 *
 * Design notes:
 *
 * 1. Search (`q`) — single string that matches EITHER a name substring (NOCASE)
 *    OR a phone-digit prefix OR an id prefix. We extract the digit run from `q`
 *    once so `"+65 9123"` and `"9123"` both hit the same phone-prefix path.
 *    Phone storage is E.164 (`+65…`) so we compare against `phone_e164` after
 *    stripping `+` and spaces; LIKE `'%…%'` on the normalised form would lose
 *    the existing idx on `phone_hash`, but we only expect ~35k members so a
 *    filtered scan is acceptable today. A follow-up can add a computed
 *    `phone_digits` column + index if latency regresses.
 *
 * 2. RBAC scope — `members:read` is `own_store` in permissions.ts. The rbac
 *    middleware has already matched the query `storeId` to the caller's
 *    scope, OR left `storeId` unset (in which case we fall back to the
 *    caller's own storeId). Boss sees everything by passing `scope='*'`
 *    through the cache-key helper.
 *
 * 3. Pagination — 1-based `page`, default 20 rows, cap at 100. We compute
 *    `total` in a second query against the same filter WHERE clause so the
 *    UI can render a correct `/ N` without pre-counting the entire table.
 *
 * 4. `tier` / `nric_masked` — the v1 schema has neither column on
 *    `cst_customers`. `tier` will be derived from `cst_cards` → `cst_card_types`
 *    in Phase 3 (retention scoring contract); for D2 we return `null`. NRIC
 *    is stored as a SHA-256 hash only (PDPA — no raw NRIC at rest) so the
 *    masked display is not recoverable without the raw at ingest time.
 *    Returning `null` is intentional and documented on the wire.
 *
 * 5. `total_spent_cents` — SUM over `txn_orders` joined by `customer_id`.
 *    We compute this via a correlated subquery per row so the LIMIT/OFFSET
 *    stays cheap (a GROUP BY over the full table would ignore the paging).
 *    Per-row subquery hits the `idx_txn_customer (customer_id,
 *    transaction_at)` index, so fan-out is bounded by the page size (≤100).
 *    Revenue kinds match the stats route: consume / topup / open_card /
 *    package_sale / voucher.
 *
 * 6. KV cache — 60s TTL via shared `makeCacheKey`. Key partitions on role +
 *    scope (storeId or '*') + hash(q + page + limit + storeId). `?bypass=1`
 *    short-circuits; HIT/MISS/BYPASS is emitted as `x-cache` for observability.
 */

import type { Context } from "hono";
import type { Env } from "../types";
import { makeCacheKey } from "../lib/cache-key";
import type { RbacVariables } from "../middleware/rbac";

/** Output row — STRING for `total_spent_cents` (bigint-as-string). */
export interface MemberRow {
  id: string;
  name: string;
  phone: string | null;
  nric_masked: string | null;
  tier: string | null;
  join_date: string | null;
  last_visit_date: string | null;
  total_spent_cents: string;
}

export interface MembersResponse {
  total: number;
  page: number;
  limit: number;
  items: MemberRow[];
}

export interface MembersFilters {
  /** Raw user search string — matched against name / phone / id. */
  q?: string | null;
  /** 1-based page. Default 1. Values < 1 are coerced to 1. */
  page?: number | null;
  /** Rows per page. Default 20. Max 100. */
  limit?: number | null;
  /**
   * Scope filter. `null` → boss (or global) view — no store filter.
   * Otherwise an exact match against `cst_customers.home_store_id`.
   */
  storeId?: string | null;
}

/**
 * Normalise pagination + search inputs. Pulled out so `computeMembers` stays
 * pure (no input validation side-effects) and tests can hit the same clamping.
 */
function normaliseFilters(filters: MembersFilters): {
  q: string | null;
  qDigits: string | null;
  page: number;
  limit: number;
  storeId: string | null;
} {
  const qRaw = (filters.q ?? "").trim();
  const q = qRaw.length > 0 ? qRaw : null;
  // Extract digit run for phone-prefix match. `"+65 9123"` → `"659123"`.
  const qDigits = q ? q.replace(/\D/g, "") || null : null;

  const rawPage = filters.page ?? 1;
  const page = rawPage < 1 || !Number.isFinite(rawPage) ? 1 : Math.floor(rawPage);

  const rawLimit = filters.limit ?? 20;
  const limit =
    rawLimit < 1 || !Number.isFinite(rawLimit)
      ? 20
      : Math.min(100, Math.floor(rawLimit));

  const storeId = filters.storeId && filters.storeId.trim().length > 0
    ? filters.storeId.trim()
    : null;

  return { q, qDigits, page, limit, storeId };
}

/**
 * Core list query. Exported so the unit test can hit it directly against a
 * better-sqlite3 D1 surrogate (see api/test/unit/members.test.ts).
 *
 * `db` must satisfy the minimal Cloudflare `D1Database` surface used here:
 *   - `prepare(sql).bind(...).first<T>()`
 *   - `prepare(sql).bind(...).all<T>()` returning `{ results: T[] }`
 */
export async function computeMembers(
  db: D1Database,
  filters: MembersFilters
): Promise<MembersResponse> {
  const { q, qDigits, page, limit, storeId } = normaliseFilters(filters);
  const offset = (page - 1) * limit;

  // WHERE fragment + bindings assembled once so the count + list queries stay
  // in sync. `status = 'active'` mirrors the stats route (we don't want
  // archived members to polute totals).
  const where: string[] = ["c.status = 'active'"];
  const bindings: unknown[] = [];

  if (storeId) {
    where.push("c.home_store_id = ?");
    bindings.push(storeId);
  }

  if (q) {
    // OR block — every branch adds to `bindings` so the `?` order in the SQL
    // matches the binding order.
    const orParts: string[] = [];

    // Name substring — NOCASE collation is declared on the column.
    orParts.push("c.full_name LIKE ?");
    bindings.push(`%${q}%`);

    // Id / legacy_id prefix match. `id LIKE 'cst-…'` is fast on the PK index.
    orParts.push("c.id LIKE ?");
    bindings.push(`${q}%`);
    orParts.push("c.legacy_id LIKE ?");
    bindings.push(`${q}%`);

    // Phone digits — strip `+ ` on the stored value and compare prefix.
    if (qDigits) {
      orParts.push(
        "REPLACE(REPLACE(REPLACE(COALESCE(c.phone_e164, ''), '+', ''), ' ', ''), '-', '') LIKE ?"
      );
      bindings.push(`${qDigits}%`);
    }

    where.push(`(${orParts.join(" OR ")})`);
  }

  const whereSql = `WHERE ${where.join(" AND ")}`;

  // Count — same WHERE, no LIMIT. Return 0 on NULL guard.
  const countSql = `SELECT count(*) AS n FROM cst_customers c ${whereSql}`;
  const countRow = await db
    .prepare(countSql)
    .bind(...bindings)
    .first<{ n: number }>();
  const total = countRow?.n ?? 0;

  // List — order by `last_visit_at DESC NULLS LAST` (SQLite sorts NULLs first
  // on ASC, last on DESC, so DESC is exactly what we want). Secondary sort on
  // `id` for stable paging when many rows share a null last_visit.
  const listSql = `
    SELECT
      c.id                  AS id,
      c.full_name           AS name,
      c.phone_e164          AS phone,
      c.joined_at           AS join_date,
      c.last_visit_at       AS last_visit_date,
      COALESCE((
        SELECT SUM(o.net_cents)
          FROM txn_orders o
         WHERE o.customer_id = c.id
           AND o.is_refund = 0
           AND o.status = 'posted'
           AND o.kind IN ('consume', 'topup', 'open_card', 'package_sale', 'voucher')
      ), 0)                 AS total_spent_cents
    FROM cst_customers c
    ${whereSql}
    ORDER BY c.last_visit_at DESC, c.id ASC
    LIMIT ? OFFSET ?
  `;

  const listRes = await db
    .prepare(listSql)
    .bind(...bindings, limit, offset)
    .all<{
      id: string;
      name: string | null;
      phone: string | null;
      join_date: string | null;
      last_visit_date: string | null;
      total_spent_cents: number | null;
    }>();

  const items: MemberRow[] = (listRes.results ?? []).map((r) => ({
    id: r.id,
    name: r.name ?? "",
    phone: r.phone ?? null,
    // See design note 4 — schema has no column for either; intentional null.
    nric_masked: null,
    tier: null,
    join_date: r.join_date ?? null,
    last_visit_date: r.last_visit_date ?? null,
    total_spent_cents: String(r.total_spent_cents ?? 0)
  }));

  return { total, page, limit, items };
}

/**
 * Hono handler. Auth + scope pre-checked by `requirePermission('members:read')`
 * middleware mounted at the route (see api/src/index.ts). Here we only:
 *
 *   1. Parse + clamp query params.
 *   2. Derive effective `storeId` from either the query param or the caller's
 *      own JWT scope when the param is absent and the caller isn't boss.
 *   3. Read-through KV cache with a 60s TTL.
 */
export async function handleMembers(
  c: Context<{ Bindings: Env; Variables: RbacVariables }>
): Promise<Response> {
  const user = c.get("user");
  const role = c.req.header("x-user-role") || user?.role || "anonymous";

  const q = c.req.query("q") ?? null;
  const page = Number(c.req.query("page") ?? "1");
  const limit = Number(c.req.query("limit") ?? "20");
  const storeIdParam = c.req.query("storeId") ?? null;

  // Effective scope: middleware already enforced that any explicit storeId
  // query param matches the caller's scope. If absent AND the caller is not
  // boss, default to the caller's own storeId so staff/manager can only see
  // their own store — this matches the "ROLE_OK-but-SCOPE_UNKNOWN" fallback
  // documented in hasPermission().
  let effectiveStoreId: string | null = null;
  if (storeIdParam) {
    effectiveStoreId = storeIdParam;
  } else if (user && user.role !== "boss" && user.storeId) {
    effectiveStoreId = user.storeId;
  }

  const bypass = c.req.query("bypass") === "1";

  // Cache scope: '*' for boss-global (no storeId), else the effective store.
  const cacheScope = effectiveStoreId ?? "*";

  const cacheKey = await makeCacheKey({
    resource: "members",
    role,
    scope: cacheScope,
    params: { q, page, limit, storeId: effectiveStoreId }
  });

  if (!bypass && c.env.CACHE) {
    try {
      const cached = await c.env.CACHE.get(cacheKey);
      if (cached) {
        const parsed = JSON.parse(cached) as MembersResponse;
        return c.json(parsed, 200, { "x-cache": "HIT" });
      }
    } catch (e) {
      console.warn("members cache parse failed", e);
    }
  }

  const body = await computeMembers(c.env.DB, {
    q,
    page,
    limit,
    storeId: effectiveStoreId
  });

  if (c.env.CACHE) {
    c.executionCtx.waitUntil(
      c.env.CACHE.put(cacheKey, JSON.stringify(body), { expirationTtl: 60 }).catch(
        (e) => console.warn("members cache put failed", e)
      )
    );
  }

  return c.json(body, 200, { "x-cache": bypass ? "BYPASS" : "MISS" });
}
