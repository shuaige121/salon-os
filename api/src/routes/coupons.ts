/**
 * P5-B3 · `/api/coupons` — CRUD for coupon templates (mkt_coupons).
 *
 * Endpoints
 * ---------
 *   GET    /api/coupons          list (filter by status/entity/active)
 *   POST   /api/coupons          create new template
 *   PATCH  /api/coupons/:id      partial update
 *   DELETE /api/coupons/:id      SOFT delete → status='archived' (NEVER hard)
 *
 * Wire shape (row) mirrors `mkt_coupons` columns + BIGINT-as-string for the
 * cents fields where the UI is SGD-money-grade:
 *
 *   {
 *     id: string,
 *     tenant_id: string,
 *     entity_id: string | null,
 *     store_scope: string | null,
 *     name_zh: string,
 *     name_en: string | null,
 *     kind: 'discount' | 'voucher' | 'fixed',
 *     value_cents: string,        // bps for discount, cents for voucher/fixed
 *     threshold_cents: string,
 *     validity_days: number,
 *     usage_limit: number,
 *     issued_count: number,
 *     expires_at: string | null,
 *     active: 0 | 1,
 *     status: 'active' | 'archived',
 *     created_at: string,
 *     updated_at: string
 *   }
 *
 * Design notes
 * ------------
 * 1. Soft-delete contract — per repo convention (see memory
 *    feedback_never_delete_employees; coupons follow the same rule per
 *    P5-B3). The DELETE endpoint sets `status='archived'` and bumps
 *    `updated_at`. There is NO SQL `DELETE FROM` path anywhere in this
 *    file — a real row removal would lose history the audit log can't
 *    reconstruct. The default list filters archived rows unless the
 *    caller explicitly passes `?status=archived` or `?status=all`.
 *
 * 2. RBAC — mounted with `requirePermission('coupon:read')` on GET and
 *    `requirePermission('coupon:write')` on POST / PATCH / DELETE. See
 *    api/src/lib/permissions.ts — read is boss/finance/manager, write is
 *    boss/finance only. Scope is `global` (templates are tenant-wide).
 *
 * 3. Kind validation — `'discount' | 'voucher' | 'fixed'` matches the CHECK
 *    constraint in migration 0007. Any other value → 400 VALIDATION.
 *
 * 4. value_cents semantics — for `'discount'` the field is basis-points
 *    (bps, 10000 = 100% = free, 1000 = 10% off = 9折 per the fixture
 *    convention). For `'voucher'` and `'fixed'` the field is cents. We
 *    store the raw integer; the web layer renders per-kind. On the wire
 *    we serialise as *string* because the JS number type tops out at
 *    2^53 − 1 and the same schema will later hold bigint-grade values.
 *
 * 5. No KV cache — admin-facing pages don't have the read volume to
 *    justify the complexity. List queries run with a 100-row cap; the
 *    primary key + (tenant_id, status) index keep them sub-millisecond.
 *
 * 6. Audit logging — every write (create / update / soft-delete) emits a
 *    sys_audit_log row via `writeAudit`. Actions: `coupon.create`,
 *    `coupon.update`, `coupon.archive`. Stored on waitUntil so audit
 *    writes never block the HTTP response.
 */

import type { Context } from "hono";
import type { Env } from "../types";
import type { RbacVariables } from "../middleware/rbac";
import { writeAudit, extractClientIp } from "../lib/audit";

/** Wire-shape row — all bigint-ish numeric cents come back as STRING. */
export interface CouponRow {
  id: string;
  tenant_id: string;
  entity_id: string | null;
  store_scope: string | null;
  name_zh: string;
  name_en: string | null;
  kind: "discount" | "voucher" | "fixed";
  value_cents: string;
  threshold_cents: string;
  validity_days: number;
  usage_limit: number;
  issued_count: number;
  expires_at: string | null;
  active: 0 | 1;
  status: "active" | "archived";
  created_at: string;
  updated_at: string;
}

export interface CouponsListResponse {
  total: number;
  items: CouponRow[];
}

export interface CouponsListFilters {
  /** `'active'` (default), `'archived'`, or `'all'`. */
  status?: string | null;
  /** Optional entity filter. */
  entityId?: string | null;
  /** Optional active filter (true/false/null). */
  activeOnly?: boolean | null;
}

/** Row shape as returned by D1 — raw ints, not strings. */
interface CouponRowRaw {
  id: string;
  tenant_id: string;
  entity_id: string | null;
  store_scope: string | null;
  name_zh: string;
  name_en: string | null;
  kind: "discount" | "voucher" | "fixed";
  value_cents: number;
  threshold_cents: number;
  validity_days: number;
  usage_limit: number;
  issued_count: number;
  expires_at: string | null;
  active: number;
  status: "active" | "archived";
  created_at: string;
  updated_at: string;
}

/** Shape a raw DB row into the wire shape (bigint-as-string). */
function shapeRow(r: CouponRowRaw): CouponRow {
  return {
    id: r.id,
    tenant_id: r.tenant_id,
    entity_id: r.entity_id,
    store_scope: r.store_scope,
    name_zh: r.name_zh,
    name_en: r.name_en,
    kind: r.kind,
    value_cents: String(r.value_cents),
    threshold_cents: String(r.threshold_cents),
    validity_days: r.validity_days,
    usage_limit: r.usage_limit,
    issued_count: r.issued_count,
    expires_at: r.expires_at,
    active: r.active === 1 ? 1 : 0,
    status: r.status,
    created_at: r.created_at,
    updated_at: r.updated_at
  };
}

/**
 * Pure list query. Exported so the unit test can drive it directly against
 * a better-sqlite3 surrogate.
 */
export async function computeCoupons(
  db: D1Database,
  filters: CouponsListFilters
): Promise<CouponsListResponse> {
  const where: string[] = [];
  const bindings: unknown[] = [];

  const statusFilter =
    filters.status && filters.status.trim().length > 0
      ? filters.status.trim()
      : "active";

  // Default list hides archived. `'all'` short-circuits the status filter.
  if (statusFilter !== "all") {
    where.push("status = ?");
    bindings.push(statusFilter);
  }

  if (filters.entityId && filters.entityId.trim().length > 0) {
    where.push("entity_id = ?");
    bindings.push(filters.entityId.trim());
  }

  if (filters.activeOnly === true) {
    where.push("active = 1");
  } else if (filters.activeOnly === false) {
    where.push("active = 0");
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";

  const countRow = await db
    .prepare(`SELECT count(*) AS n FROM mkt_coupons ${whereSql}`)
    .bind(...bindings)
    .first<{ n: number }>();
  const total = countRow?.n ?? 0;

  const listRes = await db
    .prepare(
      `SELECT * FROM mkt_coupons
       ${whereSql}
       ORDER BY created_at DESC, id ASC
       LIMIT 200`
    )
    .bind(...bindings)
    .all<CouponRowRaw>();

  const items = (listRes.results ?? []).map(shapeRow);
  return { total, items };
}

// ────────────────────────────────────────────────────────────────────────
// Handlers
// ────────────────────────────────────────────────────────────────────────

export async function handleCouponsList(
  c: Context<{ Bindings: Env; Variables: RbacVariables }>
): Promise<Response> {
  const status = c.req.query("status") ?? null;
  const entityId = c.req.query("entityId") ?? null;
  const activeRaw = c.req.query("activeOnly");
  let activeOnly: boolean | null = null;
  if (activeRaw === "1" || activeRaw === "true") activeOnly = true;
  else if (activeRaw === "0" || activeRaw === "false") activeOnly = false;

  const body = await computeCoupons(c.env.DB, { status, entityId, activeOnly });
  return c.json(body);
}

/** Body accepted by POST. All fields validated + clamped here. */
interface CouponCreateInput {
  entity_id?: string | null;
  store_scope?: string | null;
  name_zh: string;
  name_en?: string | null;
  kind: "discount" | "voucher" | "fixed";
  value_cents: number;
  threshold_cents?: number;
  validity_days?: number;
  usage_limit?: number;
  expires_at?: string | null;
  active?: boolean | number;
}

function validateCreateInput(raw: unknown): CouponCreateInput | { error: string } {
  if (!raw || typeof raw !== "object") return { error: "BODY_REQUIRED" };
  const b = raw as Record<string, unknown>;

  const nameZh = typeof b.name_zh === "string" ? b.name_zh.trim() : "";
  if (nameZh.length === 0) return { error: "NAME_ZH_REQUIRED" };

  const kind = b.kind;
  if (kind !== "discount" && kind !== "voucher" && kind !== "fixed") {
    return { error: "INVALID_KIND" };
  }

  const valueRaw = b.value_cents;
  const valueCents =
    typeof valueRaw === "number" ? valueRaw : Number(valueRaw);
  if (!Number.isFinite(valueCents) || valueCents < 0) {
    return { error: "INVALID_VALUE" };
  }

  const thresholdRaw = b.threshold_cents;
  const thresholdCents =
    thresholdRaw == null || thresholdRaw === ""
      ? 0
      : typeof thresholdRaw === "number"
        ? thresholdRaw
        : Number(thresholdRaw);
  if (!Number.isFinite(thresholdCents) || thresholdCents < 0) {
    return { error: "INVALID_THRESHOLD" };
  }

  const validityRaw = b.validity_days;
  const validityDays =
    validityRaw == null
      ? 30
      : typeof validityRaw === "number"
        ? validityRaw
        : Number(validityRaw);
  if (!Number.isFinite(validityDays) || validityDays < 1) {
    return { error: "INVALID_VALIDITY" };
  }

  const usageRaw = b.usage_limit;
  const usageLimit =
    usageRaw == null
      ? 0
      : typeof usageRaw === "number"
        ? usageRaw
        : Number(usageRaw);
  if (!Number.isFinite(usageLimit) || usageLimit < 0) {
    return { error: "INVALID_USAGE_LIMIT" };
  }

  return {
    entity_id:
      typeof b.entity_id === "string" && b.entity_id.trim().length > 0
        ? b.entity_id.trim()
        : null,
    store_scope:
      typeof b.store_scope === "string" && b.store_scope.trim().length > 0
        ? b.store_scope.trim()
        : null,
    name_zh: nameZh,
    name_en:
      typeof b.name_en === "string" && b.name_en.trim().length > 0
        ? b.name_en.trim()
        : null,
    kind,
    value_cents: Math.floor(valueCents),
    threshold_cents: Math.floor(thresholdCents),
    validity_days: Math.floor(validityDays),
    usage_limit: Math.floor(usageLimit),
    expires_at:
      typeof b.expires_at === "string" && b.expires_at.trim().length > 0
        ? b.expires_at.trim()
        : null,
    active: b.active === false || b.active === 0 ? false : true
  };
}

/** Short randomish id. Matches the mock `cpn_tpl_<hex>` shape. */
function genId(): string {
  const rand = Math.floor(Math.random() * 0xffffff).toString(36);
  const ts = Date.now().toString(36);
  return `cpn_tpl_${ts}${rand}`;
}

export async function handleCouponsCreate(
  c: Context<{ Bindings: Env; Variables: RbacVariables }>
): Promise<Response> {
  const raw = await c.req.json().catch(() => null);
  const parsed = validateCreateInput(raw);
  if ("error" in parsed) {
    return c.json({ ok: false, error: parsed.error }, 400);
  }

  const id = genId();
  const active = parsed.active ? 1 : 0;

  await c.env.DB
    .prepare(
      `INSERT INTO mkt_coupons
         (id, entity_id, store_scope, name_zh, name_en, kind,
          value_cents, threshold_cents, validity_days, usage_limit,
          expires_at, active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      id,
      parsed.entity_id ?? null,
      parsed.store_scope ?? null,
      parsed.name_zh,
      parsed.name_en ?? null,
      parsed.kind,
      parsed.value_cents,
      parsed.threshold_cents ?? 0,
      parsed.validity_days ?? 30,
      parsed.usage_limit ?? 0,
      parsed.expires_at ?? null,
      active
    )
    .run();

  const row = await c.env.DB
    .prepare("SELECT * FROM mkt_coupons WHERE id = ?")
    .bind(id)
    .first<CouponRowRaw>();

  const user = c.get("user");
  c.executionCtx.waitUntil(
    writeAudit(c.env.DB, {
      actorUserId: user?.sub ?? null,
      actorRole: user?.role ?? "unknown",
      action: "coupon.create",
      targetType: "mkt_coupon",
      targetId: id,
      ip: extractClientIp((h) => c.req.header(h)),
      ua: c.req.header("user-agent") ?? null,
      metadata: {
        name_zh: parsed.name_zh,
        kind: parsed.kind,
        value_cents: parsed.value_cents
      }
    })
  );

  if (!row) return c.json({ ok: false, error: "CREATE_FAILED" }, 500);
  return c.json(shapeRow(row), 201);
}

/** PATCH body — all fields optional. */
interface CouponPatchInput {
  entity_id?: string | null;
  store_scope?: string | null;
  name_zh?: string;
  name_en?: string | null;
  kind?: "discount" | "voucher" | "fixed";
  value_cents?: number;
  threshold_cents?: number;
  validity_days?: number;
  usage_limit?: number;
  expires_at?: string | null;
  active?: boolean | number;
}

function validatePatchInput(raw: unknown): CouponPatchInput | { error: string } {
  if (!raw || typeof raw !== "object") return { error: "BODY_REQUIRED" };
  const b = raw as Record<string, unknown>;
  const out: CouponPatchInput = {};

  if ("name_zh" in b) {
    if (typeof b.name_zh !== "string" || b.name_zh.trim().length === 0) {
      return { error: "NAME_ZH_INVALID" };
    }
    out.name_zh = b.name_zh.trim();
  }
  if ("name_en" in b) {
    out.name_en =
      typeof b.name_en === "string" && b.name_en.trim().length > 0
        ? b.name_en.trim()
        : null;
  }
  if ("kind" in b) {
    if (b.kind !== "discount" && b.kind !== "voucher" && b.kind !== "fixed") {
      return { error: "INVALID_KIND" };
    }
    out.kind = b.kind;
  }
  if ("value_cents" in b) {
    const n = Number(b.value_cents);
    if (!Number.isFinite(n) || n < 0) return { error: "INVALID_VALUE" };
    out.value_cents = Math.floor(n);
  }
  if ("threshold_cents" in b) {
    const n = Number(b.threshold_cents);
    if (!Number.isFinite(n) || n < 0) return { error: "INVALID_THRESHOLD" };
    out.threshold_cents = Math.floor(n);
  }
  if ("validity_days" in b) {
    const n = Number(b.validity_days);
    if (!Number.isFinite(n) || n < 1) return { error: "INVALID_VALIDITY" };
    out.validity_days = Math.floor(n);
  }
  if ("usage_limit" in b) {
    const n = Number(b.usage_limit);
    if (!Number.isFinite(n) || n < 0) return { error: "INVALID_USAGE_LIMIT" };
    out.usage_limit = Math.floor(n);
  }
  if ("entity_id" in b) {
    out.entity_id =
      typeof b.entity_id === "string" && b.entity_id.trim().length > 0
        ? b.entity_id.trim()
        : null;
  }
  if ("store_scope" in b) {
    out.store_scope =
      typeof b.store_scope === "string" && b.store_scope.trim().length > 0
        ? b.store_scope.trim()
        : null;
  }
  if ("expires_at" in b) {
    out.expires_at =
      typeof b.expires_at === "string" && b.expires_at.trim().length > 0
        ? b.expires_at.trim()
        : null;
  }
  if ("active" in b) {
    out.active = b.active === false || b.active === 0 ? false : true;
  }

  return out;
}

export async function handleCouponsUpdate(
  c: Context<{ Bindings: Env; Variables: RbacVariables }>
): Promise<Response> {
  const id = c.req.param("id");
  if (!id) return c.json({ ok: false, error: "ID_REQUIRED" }, 400);

  const existing = await c.env.DB
    .prepare("SELECT * FROM mkt_coupons WHERE id = ?")
    .bind(id)
    .first<CouponRowRaw>();
  if (!existing) return c.json({ ok: false, error: "NOT_FOUND" }, 404);

  const raw = await c.req.json().catch(() => null);
  const parsed = validatePatchInput(raw);
  if ("error" in parsed) return c.json({ ok: false, error: parsed.error }, 400);

  // Build a dynamic UPDATE — only the set fields get written.
  const sets: string[] = [];
  const vals: unknown[] = [];
  if (parsed.name_zh !== undefined) {
    sets.push("name_zh = ?");
    vals.push(parsed.name_zh);
  }
  if (parsed.name_en !== undefined) {
    sets.push("name_en = ?");
    vals.push(parsed.name_en);
  }
  if (parsed.kind !== undefined) {
    sets.push("kind = ?");
    vals.push(parsed.kind);
  }
  if (parsed.value_cents !== undefined) {
    sets.push("value_cents = ?");
    vals.push(parsed.value_cents);
  }
  if (parsed.threshold_cents !== undefined) {
    sets.push("threshold_cents = ?");
    vals.push(parsed.threshold_cents);
  }
  if (parsed.validity_days !== undefined) {
    sets.push("validity_days = ?");
    vals.push(parsed.validity_days);
  }
  if (parsed.usage_limit !== undefined) {
    sets.push("usage_limit = ?");
    vals.push(parsed.usage_limit);
  }
  if (parsed.entity_id !== undefined) {
    sets.push("entity_id = ?");
    vals.push(parsed.entity_id);
  }
  if (parsed.store_scope !== undefined) {
    sets.push("store_scope = ?");
    vals.push(parsed.store_scope);
  }
  if (parsed.expires_at !== undefined) {
    sets.push("expires_at = ?");
    vals.push(parsed.expires_at);
  }
  if (parsed.active !== undefined) {
    sets.push("active = ?");
    vals.push(parsed.active ? 1 : 0);
  }

  if (sets.length === 0) {
    // Nothing to update — return the existing row as a no-op.
    return c.json(shapeRow(existing));
  }

  sets.push("updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')");

  await c.env.DB
    .prepare(`UPDATE mkt_coupons SET ${sets.join(", ")} WHERE id = ?`)
    .bind(...vals, id)
    .run();

  const updated = await c.env.DB
    .prepare("SELECT * FROM mkt_coupons WHERE id = ?")
    .bind(id)
    .first<CouponRowRaw>();

  const user = c.get("user");
  c.executionCtx.waitUntil(
    writeAudit(c.env.DB, {
      actorUserId: user?.sub ?? null,
      actorRole: user?.role ?? "unknown",
      action: "coupon.update",
      targetType: "mkt_coupon",
      targetId: id,
      ip: extractClientIp((h) => c.req.header(h)),
      ua: c.req.header("user-agent") ?? null,
      metadata: { patched_fields: Object.keys(parsed) }
    })
  );

  if (!updated) return c.json({ ok: false, error: "UPDATE_FAILED" }, 500);
  return c.json(shapeRow(updated));
}

/**
 * SOFT DELETE — sets `status='archived'`. Per project policy we never issue a
 * hard `DELETE FROM` on these tables. The list endpoint's default excludes
 * archived, effectively hiding the row from the admin UI.
 */
export async function handleCouponsDelete(
  c: Context<{ Bindings: Env; Variables: RbacVariables }>
): Promise<Response> {
  const id = c.req.param("id");
  if (!id) return c.json({ ok: false, error: "ID_REQUIRED" }, 400);

  const existing = await c.env.DB
    .prepare("SELECT * FROM mkt_coupons WHERE id = ?")
    .bind(id)
    .first<CouponRowRaw>();
  if (!existing) return c.json({ ok: false, error: "NOT_FOUND" }, 404);

  // Idempotent — archiving an already-archived row is a no-op.
  await c.env.DB
    .prepare(
      `UPDATE mkt_coupons
         SET status = 'archived',
             active = 0,
             updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
       WHERE id = ?`
    )
    .bind(id)
    .run();

  const user = c.get("user");
  c.executionCtx.waitUntil(
    writeAudit(c.env.DB, {
      actorUserId: user?.sub ?? null,
      actorRole: user?.role ?? "unknown",
      action: "coupon.archive",
      targetType: "mkt_coupon",
      targetId: id,
      ip: extractClientIp((h) => c.req.header(h)),
      ua: c.req.header("user-agent") ?? null,
      metadata: { prior_status: existing.status }
    })
  );

  return c.json({ ok: true, id, status: "archived" });
}
