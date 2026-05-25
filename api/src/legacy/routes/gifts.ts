/**
 * P5-B3 · `/api/gifts` — CRUD for gift templates (mkt_gifts).
 *
 * Endpoints
 * ---------
 *   GET    /api/gifts          list (filter by status/entity/active)
 *   POST   /api/gifts          create new template
 *   PATCH  /api/gifts/:id      partial update
 *   DELETE /api/gifts/:id      SOFT delete → status='archived' (NEVER hard)
 *
 * Wire shape (row) mirrors `mkt_gifts` columns + BIGINT-as-string for the
 * cents field:
 *
 *   {
 *     id: string,
 *     tenant_id: string,
 *     entity_id: string | null,
 *     store_scope: string | null,
 *     name_zh: string,
 *     name_en: string | null,
 *     face_value_cents: string,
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
 * Follows the coupons.ts pattern verbatim — see that file for full design
 * notes. This module differs only in:
 *   - No `kind` column (gift templates have a single face-value semantic).
 *   - `face_value_cents` replaces `value_cents` + `threshold_cents`.
 *   - Default validity is 180 days (matching the fixture).
 *   - Audit action strings are `gift.create` / `gift.update` / `gift.archive`.
 */

import type { Context } from "hono";
import type { Env } from "../types";
import type { RbacVariables } from "../middleware/rbac";
import { writeAudit, extractClientIp } from "../lib/audit";

export interface GiftRow {
  id: string;
  tenant_id: string;
  entity_id: string | null;
  store_scope: string | null;
  name_zh: string;
  name_en: string | null;
  face_value_cents: string;
  validity_days: number;
  usage_limit: number;
  issued_count: number;
  expires_at: string | null;
  active: 0 | 1;
  status: "active" | "archived";
  created_at: string;
  updated_at: string;
}

export interface GiftsListResponse {
  total: number;
  items: GiftRow[];
}

export interface GiftsListFilters {
  status?: string | null;
  entityId?: string | null;
  activeOnly?: boolean | null;
}

interface GiftRowRaw {
  id: string;
  tenant_id: string;
  entity_id: string | null;
  store_scope: string | null;
  name_zh: string;
  name_en: string | null;
  face_value_cents: number;
  validity_days: number;
  usage_limit: number;
  issued_count: number;
  expires_at: string | null;
  active: number;
  status: "active" | "archived";
  created_at: string;
  updated_at: string;
}

function shapeRow(r: GiftRowRaw): GiftRow {
  return {
    id: r.id,
    tenant_id: r.tenant_id,
    entity_id: r.entity_id,
    store_scope: r.store_scope,
    name_zh: r.name_zh,
    name_en: r.name_en,
    face_value_cents: String(r.face_value_cents),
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
export async function computeGifts(
  db: D1Database,
  filters: GiftsListFilters
): Promise<GiftsListResponse> {
  const where: string[] = [];
  const bindings: unknown[] = [];

  const statusFilter =
    filters.status && filters.status.trim().length > 0
      ? filters.status.trim()
      : "active";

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
    .prepare(`SELECT count(*) AS n FROM mkt_gifts ${whereSql}`)
    .bind(...bindings)
    .first<{ n: number }>();
  const total = countRow?.n ?? 0;

  const listRes = await db
    .prepare(
      `SELECT * FROM mkt_gifts
       ${whereSql}
       ORDER BY created_at DESC, id ASC
       LIMIT 200`
    )
    .bind(...bindings)
    .all<GiftRowRaw>();

  const items = (listRes.results ?? []).map(shapeRow);
  return { total, items };
}

// ────────────────────────────────────────────────────────────────────────
// Handlers
// ────────────────────────────────────────────────────────────────────────

export async function handleGiftsList(
  c: Context<{ Bindings: Env; Variables: RbacVariables }>
): Promise<Response> {
  const status = c.req.query("status") ?? null;
  const entityId = c.req.query("entityId") ?? null;
  const activeRaw = c.req.query("activeOnly");
  let activeOnly: boolean | null = null;
  if (activeRaw === "1" || activeRaw === "true") activeOnly = true;
  else if (activeRaw === "0" || activeRaw === "false") activeOnly = false;

  const body = await computeGifts(c.env.DB, { status, entityId, activeOnly });
  return c.json(body);
}

interface GiftCreateInput {
  entity_id?: string | null;
  store_scope?: string | null;
  name_zh: string;
  name_en?: string | null;
  face_value_cents: number;
  validity_days?: number;
  usage_limit?: number;
  expires_at?: string | null;
  active?: boolean | number;
}

function validateCreateInput(raw: unknown): GiftCreateInput | { error: string } {
  if (!raw || typeof raw !== "object") return { error: "BODY_REQUIRED" };
  const b = raw as Record<string, unknown>;

  const nameZh = typeof b.name_zh === "string" ? b.name_zh.trim() : "";
  if (nameZh.length === 0) return { error: "NAME_ZH_REQUIRED" };

  const fvRaw = b.face_value_cents;
  const faceValueCents =
    typeof fvRaw === "number" ? fvRaw : Number(fvRaw);
  if (!Number.isFinite(faceValueCents) || faceValueCents <= 0) {
    return { error: "INVALID_FACE_VALUE" };
  }

  const validityRaw = b.validity_days;
  const validityDays =
    validityRaw == null
      ? 180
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
    face_value_cents: Math.floor(faceValueCents),
    validity_days: Math.floor(validityDays),
    usage_limit: Math.floor(usageLimit),
    expires_at:
      typeof b.expires_at === "string" && b.expires_at.trim().length > 0
        ? b.expires_at.trim()
        : null,
    active: b.active === false || b.active === 0 ? false : true
  };
}

function genId(): string {
  const rand = Math.floor(Math.random() * 0xffffff).toString(36);
  const ts = Date.now().toString(36);
  return `gft_tpl_${ts}${rand}`;
}

export async function handleGiftsCreate(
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
      `INSERT INTO mkt_gifts
         (id, entity_id, store_scope, name_zh, name_en,
          face_value_cents, validity_days, usage_limit,
          expires_at, active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      id,
      parsed.entity_id ?? null,
      parsed.store_scope ?? null,
      parsed.name_zh,
      parsed.name_en ?? null,
      parsed.face_value_cents,
      parsed.validity_days ?? 180,
      parsed.usage_limit ?? 0,
      parsed.expires_at ?? null,
      active
    )
    .run();

  const row = await c.env.DB
    .prepare("SELECT * FROM mkt_gifts WHERE id = ?")
    .bind(id)
    .first<GiftRowRaw>();

  const user = c.get("user");
  c.executionCtx.waitUntil(
    writeAudit(c.env.DB, {
      actorUserId: user?.sub ?? null,
      actorRole: user?.role ?? "unknown",
      action: "gift.create",
      targetType: "mkt_gift",
      targetId: id,
      ip: extractClientIp((h) => c.req.header(h)),
      ua: c.req.header("user-agent") ?? null,
      metadata: {
        name_zh: parsed.name_zh,
        face_value_cents: parsed.face_value_cents
      }
    })
  );

  if (!row) return c.json({ ok: false, error: "CREATE_FAILED" }, 500);
  return c.json(shapeRow(row), 201);
}

interface GiftPatchInput {
  entity_id?: string | null;
  store_scope?: string | null;
  name_zh?: string;
  name_en?: string | null;
  face_value_cents?: number;
  validity_days?: number;
  usage_limit?: number;
  expires_at?: string | null;
  active?: boolean | number;
}

function validatePatchInput(raw: unknown): GiftPatchInput | { error: string } {
  if (!raw || typeof raw !== "object") return { error: "BODY_REQUIRED" };
  const b = raw as Record<string, unknown>;
  const out: GiftPatchInput = {};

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
  if ("face_value_cents" in b) {
    const n = Number(b.face_value_cents);
    if (!Number.isFinite(n) || n <= 0) return { error: "INVALID_FACE_VALUE" };
    out.face_value_cents = Math.floor(n);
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

export async function handleGiftsUpdate(
  c: Context<{ Bindings: Env; Variables: RbacVariables }>
): Promise<Response> {
  const id = c.req.param("id");
  if (!id) return c.json({ ok: false, error: "ID_REQUIRED" }, 400);

  const existing = await c.env.DB
    .prepare("SELECT * FROM mkt_gifts WHERE id = ?")
    .bind(id)
    .first<GiftRowRaw>();
  if (!existing) return c.json({ ok: false, error: "NOT_FOUND" }, 404);

  const raw = await c.req.json().catch(() => null);
  const parsed = validatePatchInput(raw);
  if ("error" in parsed) return c.json({ ok: false, error: parsed.error }, 400);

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
  if (parsed.face_value_cents !== undefined) {
    sets.push("face_value_cents = ?");
    vals.push(parsed.face_value_cents);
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
    return c.json(shapeRow(existing));
  }

  sets.push("updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')");

  await c.env.DB
    .prepare(`UPDATE mkt_gifts SET ${sets.join(", ")} WHERE id = ?`)
    .bind(...vals, id)
    .run();

  const updated = await c.env.DB
    .prepare("SELECT * FROM mkt_gifts WHERE id = ?")
    .bind(id)
    .first<GiftRowRaw>();

  const user = c.get("user");
  c.executionCtx.waitUntil(
    writeAudit(c.env.DB, {
      actorUserId: user?.sub ?? null,
      actorRole: user?.role ?? "unknown",
      action: "gift.update",
      targetType: "mkt_gift",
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
 * SOFT DELETE — sets `status='archived'`. Mirrors handleCouponsDelete.
 */
export async function handleGiftsDelete(
  c: Context<{ Bindings: Env; Variables: RbacVariables }>
): Promise<Response> {
  const id = c.req.param("id");
  if (!id) return c.json({ ok: false, error: "ID_REQUIRED" }, 400);

  const existing = await c.env.DB
    .prepare("SELECT * FROM mkt_gifts WHERE id = ?")
    .bind(id)
    .first<GiftRowRaw>();
  if (!existing) return c.json({ ok: false, error: "NOT_FOUND" }, 404);

  await c.env.DB
    .prepare(
      `UPDATE mkt_gifts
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
      action: "gift.archive",
      targetType: "mkt_gift",
      targetId: id,
      ip: extractClientIp((h) => c.req.header(h)),
      ua: c.req.header("user-agent") ?? null,
      metadata: { prior_status: existing.status }
    })
  );

  return c.json({ ok: true, id, status: "archived" });
}
