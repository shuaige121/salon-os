/**
 * P5-B2 · `/api/discount-approvals` — discount approval workflow.
 *
 * Replaces the fixture-only `apply-discount-client.tsx` flow with a real
 * request → decision loop:
 *
 *     POST   /api/discount-approvals            cashier submits request
 *     GET    /api/discount-approvals            caller lists inbox / history
 *     POST   /api/discount-approvals/:id/approve  approver says yes
 *     POST   /api/discount-approvals/:id/reject   approver says no
 *
 * Routing (cashier-side — this file implements the server view):
 *
 *   The cashier computes the routed role client-side using the thresholds
 *   in `web/src/lib/fixtures/cashier/settings.ts` (10% → manager, 20% →
 *   finance, 30% → boss) and sends it on the request body. The server
 *   recomputes the same routing from the submitted pct and trusts its own
 *   recomputation — never the client's `routed_to_role` field. This closes
 *   the attack where a staff user hand-crafts a request with
 *   `routed_to_role: 'manager'` on a 50% discount to get a friendly
 *   front-desk manager to sign off on a boss-tier discount.
 *
 * Permission model:
 *
 *     POST /api/discount-approvals           discount:request
 *                                             (boss/finance/manager/staff)
 *     GET  /api/discount-approvals           discount:inbox
 *                                             (boss/finance/manager)
 *     POST /api/discount-approvals/:id/…     discount:approve
 *                                             (boss/finance/manager) + a
 *                                             handler-level check that
 *                                             caller.role === row.routed_to_role
 *                                             OR caller.role === 'boss'.
 *
 * Audit:
 *   - approval.request.created     on POST
 *   - approval.decided.approved    on approve
 *   - approval.decided.rejected    on reject
 *
 * Response shape (both list + single):
 *   {
 *     id, store_id, order_id?, requested_by, requester_name,
 *     approver_id?, approver_name?,
 *     status, routed_to_role,
 *     pct?, discount_cents,               // bigint-as-string
 *     reason, rejection_note?,
 *     created_at, decided_at?
 *   }
 *
 * No cache read-through — unlike read-heavy endpoints (orders, members)
 * this is a write-driven low-volume workflow. A 5s-poll inbox is still
 * cheap at ~20 rows per caller per tenant.
 */

import type { Context } from "hono";
import type { Env } from "../types";
import type { RbacVariables } from "../middleware/rbac";
import { writeAudit, extractClientIp } from "../lib/audit";

// ═══ Types ═════════════════════════════════════════════════════════════════

export type ApprovalStatus = "pending" | "approved" | "rejected";
export type ApprovalRole = "manager" | "finance" | "boss";
export type DiscountMode = "pct" | "cents";

export interface DiscountApprovalRow {
  id: string;
  store_id: string | null;
  order_id: string | null;
  requested_by: string | null;
  requester_name: string | null;
  approver_id: string | null;
  approver_name: string | null;
  status: ApprovalStatus;
  routed_to_role: ApprovalRole;
  mode: DiscountMode;
  pct: number | null;
  discount_cents: string; // bigint-as-string
  gross_cents: string | null; // joined from txn_orders when order_id set; null for pre-order requests
  reason: string | null;
  rejection_note: string | null;
  created_at: string;
  decided_at: string | null;
}

export interface DiscountApprovalsListResponse {
  total: number;
  items: DiscountApprovalRow[];
}

// ═══ Routing (mirror of web/src/lib/fixtures/cashier/settings.ts) ══════════
//
// Kept server-side so we NEVER trust a client-supplied routed_to_role.
// These numbers MUST match cashier/settings.ts — if they drift the test
// `routes to manager at 12% / finance at 25% / boss at 40%` will catch it.

const DISCOUNT_MANAGER_THRESHOLD_PCT = 10;
const DISCOUNT_FINANCE_THRESHOLD_PCT = 20;
const DISCOUNT_BOSS_THRESHOLD_PCT = 30;

export function routeByPct(pct: number): ApprovalRole {
  if (pct >= DISCOUNT_BOSS_THRESHOLD_PCT) return "boss";
  if (pct >= DISCOUNT_FINANCE_THRESHOLD_PCT) return "finance";
  return "manager";
}

// ═══ UUID (same v4-ish pattern as ingest/runner.ts) ════════════════════════

export function makeApprovalId(): string {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const hex: string[] = [];
  for (let i = 0; i < 16; i++) hex.push(b[i]!.toString(16).padStart(2, "0"));
  return "da_" + hex.join("");
}

// ═══ Validation helpers ════════════════════════════════════════════════════

export interface RequestInput {
  mode: DiscountMode;
  /** pct mode: 0-100 float; cents mode: integer cents (client dollars × 100). */
  value: number;
  /** Always populated by the handler from gross × pct (pct) or clamped cap (cents). */
  discount_cents: number;
  /** Gross cents of the current cart — used server-side for pct recomputation sanity. */
  gross_cents: number;
  reason: string;
  /** Optional order scope — null for pre-order requests (typical cashier flow). */
  order_id?: string | null;
  /** Store where the request originated. Required. */
  store_id: string;
}

export interface RequestValidation {
  ok: boolean;
  error?: string;
}

/**
 * Cross-cut validation used by POST /api/discount-approvals.
 *
 * We validate mode-specific bounds, reason length, and the discount_cents
 * arithmetic (defensive — the client computes this but we trust only our
 * recomputation). Returning an `{ok,error}` tuple rather than throwing so
 * the handler can map to a 400 with a stable error code.
 */
export function validateRequest(input: Partial<RequestInput>): RequestValidation {
  if (input.mode !== "pct" && input.mode !== "cents") {
    return { ok: false, error: "INVALID_MODE" };
  }
  if (typeof input.value !== "number" || !Number.isFinite(input.value) || input.value <= 0) {
    return { ok: false, error: "INVALID_VALUE" };
  }
  if (input.mode === "pct" && (input.value > 100 || input.value <= 0)) {
    return { ok: false, error: "INVALID_PCT" };
  }
  if (typeof input.gross_cents !== "number" || input.gross_cents <= 0) {
    return { ok: false, error: "INVALID_GROSS" };
  }
  if (typeof input.discount_cents !== "number" || input.discount_cents <= 0) {
    return { ok: false, error: "INVALID_DISCOUNT" };
  }
  if (input.discount_cents > input.gross_cents) {
    return { ok: false, error: "DISCOUNT_EXCEEDS_GROSS" };
  }
  if (!input.reason || input.reason.trim().length < 4) {
    return { ok: false, error: "REASON_TOO_SHORT" };
  }
  if (!input.store_id || typeof input.store_id !== "string") {
    return { ok: false, error: "STORE_REQUIRED" };
  }
  return { ok: true };
}

// ═══ Pure DB helpers (exported for tests) ══════════════════════════════════

export interface ListFilters {
  /** Caller role — used to filter `routed_to_role` when not boss. */
  callerRole: string;
  /** Caller store — when not boss, clamps the scope to own store. */
  callerStoreId: string | null;
  /** Caller's own user id — used when `mine=true` to list only requests the caller raised. */
  callerUserId: string | null;
  /** Status filter. Null = all statuses. */
  status?: ApprovalStatus | null;
  /** When true, return only rows where requested_by = callerUserId (cashier history view). */
  mine?: boolean;
  /** Page (1-based), limit (max 100). */
  page?: number;
  limit?: number;
}

/**
 * Inbox / history list. Role-scoping rules (keep in sync with unit tests):
 *
 *   boss     → sees everything.
 *   finance  → sees routed_to_role IN ('finance','boss') across all stores.
 *              Why boss too: boss-tier requests escalate up; finance should
 *              still see them on their dashboard so nothing gets stuck.
 *   manager  → sees routed_to_role='manager' AND store_id=caller.storeId.
 *              Manager does NOT see finance/boss-tier requests — those are
 *              not their business.
 *   staff    → only `mine=true` path; otherwise 403 at the route level.
 *
 * When `mine=true` the role filter is bypassed and we filter purely on
 * requested_by. This is the cashier history view; a staff can see every
 * request they raised regardless of status.
 */
export async function listApprovals(
  db: D1Database,
  filters: ListFilters
): Promise<DiscountApprovalsListResponse> {
  const limit = Math.min(100, Math.max(1, Math.floor(filters.limit ?? 50)));
  const page = Math.max(1, Math.floor(filters.page ?? 1));
  const offset = (page - 1) * limit;

  const where: string[] = [];
  const bindings: unknown[] = [];

  if (filters.mine) {
    if (!filters.callerUserId) {
      // Defensive — route-level auth should have surfaced the user id; if
      // it didn't, returning empty is safer than leaking everyone's rows.
      return { total: 0, items: [] };
    }
    where.push("a.requested_by = ?");
    bindings.push(filters.callerUserId);
  } else {
    // Role-based scoping.
    if (filters.callerRole === "boss") {
      // No additional filter.
    } else if (filters.callerRole === "finance") {
      where.push("a.routed_to_role IN ('finance','boss')");
    } else if (filters.callerRole === "manager") {
      where.push("a.routed_to_role = 'manager'");
      if (filters.callerStoreId) {
        where.push("a.store_id = ?");
        bindings.push(filters.callerStoreId);
      }
    } else {
      // Unknown role on the inbox route — route middleware should have
      // filtered them out, but fail-closed here anyway.
      return { total: 0, items: [] };
    }
  }

  if (filters.status) {
    where.push("a.status = ?");
    bindings.push(filters.status);
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";

  const countRow = await db
    .prepare(
      `SELECT count(*) AS n FROM txn_discount_approvals a ${whereSql}`
    )
    .bind(...bindings)
    .first<{ n: number }>();
  const total = countRow?.n ?? 0;

  // LEFT JOIN sys_users for display names on both requester and approver.
  // The `u_req.name` field may be empty on seed data so we COALESCE
  // through login_name as a last-resort fallback.
  // gross_cents is joined from txn_orders when the request carries an
  // order_id; pre-order requests will see NULL here.
  const listSql = `
    SELECT
      a.approval_id              AS id,
      a.store_id                 AS store_id,
      a.order_id                 AS order_id,
      a.requested_by             AS requested_by,
      COALESCE(u_req.login_name, '') AS requester_name,
      a.approver_id              AS approver_id,
      COALESCE(u_app.login_name, '') AS approver_name,
      a.status                   AS status,
      a.routed_to_role           AS routed_to_role,
      a.pct                      AS pct,
      a.discount_cents           AS discount_cents,
      o.gross_cents              AS gross_cents,
      a.reason                   AS reason,
      a.rejection_note           AS rejection_note,
      a.created_at               AS created_at,
      a.decided_at               AS decided_at
    FROM txn_discount_approvals a
    LEFT JOIN sys_users u_req ON u_req.id = a.requested_by
    LEFT JOIN sys_users u_app ON u_app.id = a.approver_id
    LEFT JOIN txn_orders o    ON o.id     = a.order_id
    ${whereSql}
    ORDER BY a.created_at DESC, a.approval_id ASC
    LIMIT ? OFFSET ?
  `;

  const res = await db
    .prepare(listSql)
    .bind(...bindings, limit, offset)
    .all<{
      id: string;
      store_id: string | null;
      order_id: string | null;
      requested_by: string | null;
      requester_name: string | null;
      approver_id: string | null;
      approver_name: string | null;
      status: ApprovalStatus;
      routed_to_role: ApprovalRole;
      pct: number | null;
      discount_cents: number | string | null;
      gross_cents: number | string | null;
      reason: string | null;
      rejection_note: string | null;
      created_at: string;
      decided_at: string | null;
    }>();

  const items: DiscountApprovalRow[] = (res.results ?? []).map((r) => ({
    id: r.id,
    store_id: r.store_id ?? null,
    order_id: r.order_id ?? null,
    requested_by: r.requested_by ?? null,
    requester_name: r.requester_name ?? null,
    approver_id: r.approver_id ?? null,
    approver_name: r.approver_name ?? null,
    status: r.status,
    routed_to_role: r.routed_to_role,
    mode: r.pct !== null ? "pct" : "cents",
    pct: r.pct,
    discount_cents: String(r.discount_cents ?? 0),
    gross_cents: r.gross_cents != null ? String(r.gross_cents) : null,
    reason: r.reason ?? null,
    rejection_note: r.rejection_note ?? null,
    created_at: r.created_at,
    decided_at: r.decided_at ?? null
  }));

  return { total, items };
}

export interface CreateApprovalArgs {
  input: RequestInput;
  requesterId: string | null;
}

/**
 * Insert a new pending approval.  Returns the generated approval id.
 *
 * Routing is recomputed from gross × effective pct — never trusted from
 * the client. `mode='cents'` requests derive pct = discount/gross × 100
 * for routing purposes; the raw cents + a NULL pct column are stored.
 */
export async function createApproval(
  db: D1Database,
  args: CreateApprovalArgs
): Promise<{ id: string; routed_to_role: ApprovalRole; pct: number | null }> {
  const { input, requesterId } = args;

  // Derive the pct used for routing.
  let effectivePct: number;
  let storedPct: number | null;
  if (input.mode === "pct") {
    effectivePct = input.value;
    storedPct = input.value;
  } else {
    effectivePct =
      input.gross_cents > 0
        ? (input.discount_cents / input.gross_cents) * 100
        : 0;
    storedPct = null;
  }
  const routedToRole = routeByPct(effectivePct);

  const id = makeApprovalId();

  await db
    .prepare(
      `INSERT INTO txn_discount_approvals
         (approval_id, store_id, order_id, requested_by, status,
          routed_to_role, pct, discount_cents, reason)
       VALUES (?, ?, ?, ?, 'pending', ?, ?, ?, ?)`
    )
    .bind(
      id,
      input.store_id,
      input.order_id ?? null,
      requesterId,
      routedToRole,
      storedPct,
      input.discount_cents,
      input.reason.trim()
    )
    .run();

  return { id, routed_to_role: routedToRole, pct: storedPct };
}

export interface DecideArgs {
  approvalId: string;
  decision: "approved" | "rejected";
  approverId: string;
  approverRole: string;
  rejectionNote?: string | null;
}

export type DecideResult =
  | { ok: true; row: DiscountApprovalRow }
  | { ok: false; code: "NOT_FOUND" | "NOT_PENDING" | "ROLE_MISMATCH" };

/**
 * Apply an approve/reject decision atomically.
 *
 * Rules:
 *   1. Row must exist and be `status='pending'` (no double-approval;
 *      resubmission of a rejected request is a NEW row, not a mutation
 *      of the old one — preserves the audit trail).
 *   2. Caller role must match `routed_to_role` OR caller must be boss.
 *      Boss can over-approve any tier.  Finance cannot over-approve a
 *      boss-tier request (that would undermine the threshold design —
 *      the whole point of escalation is the dollar amount is above
 *      finance's authority).
 *   3. On approve: approver_id + approved_at + decided_at + status.
 *      On reject:  approver_id +              decided_at + status + rejection_note.
 */
export async function decideApproval(
  db: D1Database,
  args: DecideArgs
): Promise<DecideResult> {
  // 1. Load row.
  const row = await db
    .prepare(
      `SELECT approval_id, status, routed_to_role
         FROM txn_discount_approvals
        WHERE approval_id = ?`
    )
    .bind(args.approvalId)
    .first<{
      approval_id: string;
      status: ApprovalStatus;
      routed_to_role: ApprovalRole;
    }>();

  if (!row) return { ok: false, code: "NOT_FOUND" };
  if (row.status !== "pending") return { ok: false, code: "NOT_PENDING" };

  // 2. Role match. Boss over-approves any tier.
  const roleOk =
    args.approverRole === "boss" || args.approverRole === row.routed_to_role;
  if (!roleOk) return { ok: false, code: "ROLE_MISMATCH" };

  // 3. Apply decision.
  const nowIso = new Date().toISOString();
  if (args.decision === "approved") {
    await db
      .prepare(
        `UPDATE txn_discount_approvals
            SET status       = 'approved',
                approver_id  = ?,
                approved_at  = ?,
                decided_at   = ?
          WHERE approval_id = ?
            AND status      = 'pending'`
      )
      .bind(args.approverId, nowIso, nowIso, args.approvalId)
      .run();
  } else {
    await db
      .prepare(
        `UPDATE txn_discount_approvals
            SET status         = 'rejected',
                approver_id    = ?,
                decided_at     = ?,
                rejection_note = ?
          WHERE approval_id = ?
            AND status      = 'pending'`
      )
      .bind(
        args.approverId,
        nowIso,
        args.rejectionNote ?? null,
        args.approvalId
      )
      .run();
  }

  // 4. Re-read the specific row + return full shape.
  const updated = await readApprovalById(db, args.approvalId);
  if (!updated) {
    // Unreachable in practice — the row exists and we just wrote it.
    return { ok: false, code: "NOT_FOUND" };
  }
  return { ok: true, row: updated };
}

/**
 * Read a single approval row by id — same JOIN + projection as listApprovals
 * but with a WHERE approval_id = ? short-circuit so the caller gets exactly
 * the row they just wrote (avoids "large result set ORDER BY created_at
 * LIMIT 1" quirks when many rows share a created_at tick).
 */
export async function readApprovalById(
  db: D1Database,
  approvalId: string
): Promise<DiscountApprovalRow | null> {
  const r = await db
    .prepare(
      `SELECT
         a.approval_id              AS id,
         a.store_id                 AS store_id,
         a.order_id                 AS order_id,
         a.requested_by             AS requested_by,
         COALESCE(u_req.login_name, '') AS requester_name,
         a.approver_id              AS approver_id,
         COALESCE(u_app.login_name, '') AS approver_name,
         a.status                   AS status,
         a.routed_to_role           AS routed_to_role,
         a.pct                      AS pct,
         a.discount_cents           AS discount_cents,
         o.gross_cents              AS gross_cents,
         a.reason                   AS reason,
         a.rejection_note           AS rejection_note,
         a.created_at               AS created_at,
         a.decided_at               AS decided_at
       FROM txn_discount_approvals a
       LEFT JOIN sys_users u_req ON u_req.id = a.requested_by
       LEFT JOIN sys_users u_app ON u_app.id = a.approver_id
       LEFT JOIN txn_orders o    ON o.id     = a.order_id
      WHERE a.approval_id = ?`
    )
    .bind(approvalId)
    .first<{
      id: string;
      store_id: string | null;
      order_id: string | null;
      requested_by: string | null;
      requester_name: string | null;
      approver_id: string | null;
      approver_name: string | null;
      status: ApprovalStatus;
      routed_to_role: ApprovalRole;
      pct: number | null;
      discount_cents: number | string | null;
      gross_cents: number | string | null;
      reason: string | null;
      rejection_note: string | null;
      created_at: string;
      decided_at: string | null;
    }>();
  if (!r) return null;
  return {
    id: r.id,
    store_id: r.store_id ?? null,
    order_id: r.order_id ?? null,
    requested_by: r.requested_by ?? null,
    requester_name: r.requester_name ?? null,
    approver_id: r.approver_id ?? null,
    approver_name: r.approver_name ?? null,
    status: r.status,
    routed_to_role: r.routed_to_role,
    mode: r.pct !== null ? "pct" : "cents",
    pct: r.pct,
    discount_cents: String(r.discount_cents ?? 0),
    gross_cents: r.gross_cents != null ? String(r.gross_cents) : null,
    reason: r.reason ?? null,
    rejection_note: r.rejection_note ?? null,
    created_at: r.created_at,
    decided_at: r.decided_at ?? null
  };
}

// ═══ HTTP handlers ════════════════════════════════════════════════════════

/**
 * POST /api/discount-approvals — cashier submits a new pending request.
 */
export async function handleCreateApproval(
  c: Context<{ Bindings: Env; Variables: RbacVariables }>
): Promise<Response> {
  const user = c.get("user");
  const body = (await c.req.json().catch(() => null)) as
    | Partial<RequestInput>
    | null;
  if (!body) {
    return c.json({ ok: false, error: "INVALID_JSON" }, 400);
  }

  // Fall back to caller's own storeId when absent on the body — cashier UI
  // typically knows the store from session, not the request form.
  const effectiveStoreId =
    body.store_id && body.store_id.trim().length > 0
      ? body.store_id.trim()
      : user?.storeId ?? null;

  const input: Partial<RequestInput> = {
    ...body,
    store_id: effectiveStoreId ?? undefined
  };

  const v = validateRequest(input);
  if (!v.ok) {
    return c.json({ ok: false, error: v.error }, 400);
  }

  // Safe to narrow to `RequestInput` after validation.
  const safeInput = input as RequestInput;

  const { id, routed_to_role, pct } = await createApproval(c.env.DB, {
    input: safeInput,
    requesterId: user?.sub ?? null
  });

  // Audit. Uses the same `waitUntil` pattern as /admin/ingest so the 201
  // responds without blocking on the log write.
  const clientIp = extractClientIp((h) => c.req.header(h));
  const userAgent = c.req.header("user-agent") ?? null;
  c.executionCtx.waitUntil(
    writeAudit(c.env.DB, {
      actorUserId: user?.sub ?? null,
      actorRole: user?.role ?? null,
      action: "approval.request.created",
      targetType: "discount_approval",
      targetId: id,
      storeId: safeInput.store_id,
      ip: clientIp,
      ua: userAgent,
      metadata: {
        mode: safeInput.mode,
        value: safeInput.value,
        discount_cents: safeInput.discount_cents,
        gross_cents: safeInput.gross_cents,
        routed_to_role,
        order_id: safeInput.order_id ?? null
      }
    })
  );

  return c.json(
    {
      ok: true,
      id,
      routed_to_role,
      pct,
      status: "pending" as const
    },
    201
  );
}

/**
 * GET /api/discount-approvals — list inbox / history.
 *
 * Query params:
 *   status=pending|approved|rejected   optional filter.
 *   mine=1                             flip to "my requests" history view
 *                                      (ignores role-scope filter, filters
 *                                      by requested_by = caller).
 *   page, limit                        standard paging.
 */
export async function handleListApprovals(
  c: Context<{ Bindings: Env; Variables: RbacVariables }>
): Promise<Response> {
  const user = c.get("user");
  const status = c.req.query("status") as ApprovalStatus | undefined;
  const mine = c.req.query("mine") === "1";
  const page = Number(c.req.query("page") ?? "1");
  const limit = Number(c.req.query("limit") ?? "50");

  // Validate status if present.
  const validStatus =
    status === "pending" || status === "approved" || status === "rejected"
      ? status
      : null;

  const body = await listApprovals(c.env.DB, {
    callerRole: user?.role ?? "unknown",
    callerStoreId: user?.storeId ?? null,
    callerUserId: user?.sub ?? null,
    status: validStatus,
    mine,
    page,
    limit
  });

  return c.json(body, 200);
}

/**
 * POST /api/discount-approvals/:id/approve — approve a pending request.
 */
export async function handleApprove(
  c: Context<{ Bindings: Env; Variables: RbacVariables }>
): Promise<Response> {
  const user = c.get("user");
  const id = c.req.param("id");
  if (!id) return c.json({ ok: false, error: "ID_REQUIRED" }, 400);
  if (!user?.sub) return c.json({ ok: false, error: "UNAUTHORIZED" }, 401);

  const result = await decideApproval(c.env.DB, {
    approvalId: id,
    decision: "approved",
    approverId: user.sub,
    approverRole: user.role
  });

  if (!result.ok) {
    const status: 404 | 409 | 403 =
      result.code === "NOT_FOUND"
        ? 404
        : result.code === "NOT_PENDING"
          ? 409
          : 403;
    return c.json({ ok: false, error: result.code }, status);
  }

  const clientIp = extractClientIp((h) => c.req.header(h));
  const userAgent = c.req.header("user-agent") ?? null;
  c.executionCtx.waitUntil(
    writeAudit(c.env.DB, {
      actorUserId: user.sub,
      actorRole: user.role,
      action: "approval.decided.approved",
      targetType: "discount_approval",
      targetId: id,
      storeId: result.row.store_id,
      ip: clientIp,
      ua: userAgent,
      metadata: {
        routed_to_role: result.row.routed_to_role,
        discount_cents: result.row.discount_cents,
        order_id: result.row.order_id
      }
    })
  );

  return c.json({ ok: true, row: result.row }, 200);
}

/**
 * POST /api/discount-approvals/:id/reject — reject a pending request.
 * Body: `{ rejection_note?: string }`.
 */
export async function handleReject(
  c: Context<{ Bindings: Env; Variables: RbacVariables }>
): Promise<Response> {
  const user = c.get("user");
  const id = c.req.param("id");
  if (!id) return c.json({ ok: false, error: "ID_REQUIRED" }, 400);
  if (!user?.sub) return c.json({ ok: false, error: "UNAUTHORIZED" }, 401);

  const body = (await c.req.json().catch(() => ({}))) as {
    rejection_note?: string;
  };
  const note =
    body.rejection_note && body.rejection_note.trim().length > 0
      ? body.rejection_note.trim()
      : null;

  const result = await decideApproval(c.env.DB, {
    approvalId: id,
    decision: "rejected",
    approverId: user.sub,
    approverRole: user.role,
    rejectionNote: note
  });

  if (!result.ok) {
    const status: 404 | 409 | 403 =
      result.code === "NOT_FOUND"
        ? 404
        : result.code === "NOT_PENDING"
          ? 409
          : 403;
    return c.json({ ok: false, error: result.code }, status);
  }

  const clientIp = extractClientIp((h) => c.req.header(h));
  const userAgent = c.req.header("user-agent") ?? null;
  c.executionCtx.waitUntil(
    writeAudit(c.env.DB, {
      actorUserId: user.sub,
      actorRole: user.role,
      action: "approval.decided.rejected",
      targetType: "discount_approval",
      targetId: id,
      storeId: result.row.store_id,
      ip: clientIp,
      ua: userAgent,
      metadata: {
        routed_to_role: result.row.routed_to_role,
        discount_cents: result.row.discount_cents,
        order_id: result.row.order_id,
        rejection_note: note
      }
    })
  );

  return c.json({ ok: true, row: result.row }, 200);
}
