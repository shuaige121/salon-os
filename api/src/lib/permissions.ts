/**
 * Salon OS · API-side canonical RBAC permission map (C8-B).
 *
 * This mirrors — and extends — `web/src/lib/permissions.ts`. The web file
 * governs UI render-gating (hide/show settings tiles, page 403 screens). The
 * API file governs *server-side* enforcement at the HTTP edge: 403 before the
 * handler runs, regardless of what UI the client renders.
 *
 * Why keep two files synced rather than import from @salon-os/shared:
 *   - Shared package deliberately stays runtime-dependency-free (README/types
 *     only). Cloudflare Workers + Edge bundlers both ship this just fine as
 *     a tiny literal map; pulling it into /shared would drag zero code but
 *     also gain zero benefit (API needs more keys + scoping flag than web).
 *   - Keys here are route-centric (`members:read`, `orders:write:own_store`)
 *     rather than UI-centric (`settings.stores`). The UI file can later
 *     either (a) re-export a subset or (b) evolve to use the same keys; that
 *     is scope for C8-C, not C8-B.
 *
 * Scope-aware keys (suffix `:own_store`) trigger an additional store-id
 * comparison in the rbac middleware — see `api/src/middleware/rbac.ts`.
 *
 * Keep this file pure TS, no runtime deps — it must be safe to import from
 * both the Worker bundle and from unit tests running under Node.
 */
import type { JwtPayload } from "../auth/jwt";

export type Role = "boss" | "finance" | "manager" | "staff" | "customer";

/** Scope modes supported today. Extend as new route families land. */
export type PermissionScope = "global" | "own_store" | "own_entity";

export interface PermissionEntry {
  /** Human-readable label (zh-CN first, same style as web/). */
  label: string;
  /** Roles that MAY exercise this permission. Exact match — no hierarchy. */
  roles: Role[];
  /**
   * Scope policy. When `own_store` or `own_entity`, the rbac middleware
   * additionally compares the JWT scope claim against the resource being
   * accessed (from query-string `storeId` / `entityId` today; request body
   * later if needed).
   */
  scope: PermissionScope;
}

/**
 * Canonical route-level permissions.
 *
 * Naming convention: `<resource>:<verb>[:<scope-hint>]`. The `<scope-hint>`
 * is informational — actual scope enforcement is driven by the `scope` field.
 *
 * Typed as `Record<string, PermissionEntry>` (not `as const`) so downstream
 * code can compare `entry.scope === "own_entity"` even if no current key
 * uses that scope value — TS would otherwise narrow the literal union too
 * aggressively and flag the comparison as impossible.
 */
export const PERMISSIONS: Record<string, PermissionEntry> = {
  // ── Core read/write paths (D1-D5 will bind these) ──────────────────────
  "members:read": {
    label: "会员列表查看",
    roles: ["boss", "finance", "manager", "staff"],
    scope: "own_store"
  },
  "members:write": {
    label: "会员信息编辑",
    roles: ["boss", "finance", "manager"],
    scope: "own_store"
  },
  "orders:read": {
    label: "订单查询",
    roles: ["boss", "finance", "manager", "staff"],
    scope: "own_store"
  },
  "orders:write": {
    label: "订单开单 / 改单",
    roles: ["boss", "finance", "manager", "staff"],
    scope: "own_store"
  },
  "orders:void": {
    label: "作废交易",
    roles: ["boss", "finance", "manager"],
    scope: "own_store"
  },
  // P5-B1 · POST /api/orders/:sn/refund — boss-critical midnight refund flow.
  // Roles match the contract card (boss / finance / manager) — staff are
  // deliberately excluded so the cashier terminal cannot self-issue refunds.
  // Scope own_store: the rbac middleware's `own_store` path reads the
  // query-string storeId but refund is a :sn-addressed route with no
  // ?storeId= in practice. The handler resolves the original order's
  // store_id first and re-runs hasPermission() against it before inserting
  // the refund row — see api/src/routes/orders.ts §handleRefund.
  "pos.refund": {
    label: "POS · 退款开单",
    roles: ["boss", "finance", "manager"],
    scope: "own_store"
  },
  "stats:read": {
    label: "报表 / 统计查询",
    roles: ["boss", "finance", "manager"],
    scope: "own_store"
  },
  "reports:read": {
    // Wave 2.2.3 D4-mgr-fix (Option B): phase-1 contract spec says "manager
    // sees own store". Previously this was `roles: [boss, finance], scope: global`
    // which meant manager hit 403 at the middleware — contract-vs-impl mismatch
    // flagged by D4 QA. Now: manager added, scope flipped to `own_store`.
    //   - boss → hasPermission() bypass still grants global.
    //   - finance → middleware passes when no ?storeId= (ctx.storeId=null),
    //     handler then returns null (aggregate). Drill-down via ?storeId=<X>
    //     from finance requires the caller to omit the param and trust the
    //     handler (finance typically has storeId=null in JWT → would fail the
    //     own_store comparison). This matches the `employees:read` pattern.
    //   - manager → middleware matches payload.storeId against ctx.storeId if
    //     provided; handler falls back to user.storeId when omitted.
    label: "财务报表",
    roles: ["boss", "finance", "manager"],
    scope: "own_store"
  },
  "employees:read": {
    label: "员工列表",
    roles: ["boss", "finance", "manager"],
    scope: "own_store"
  },
  "employees:write": {
    label: "员工档案编辑",
    roles: ["boss", "finance"],
    scope: "global"
  },

  // ── Admin / ingest (CF0) ───────────────────────────────────────────────
  "admin:ingest": {
    label: "数据导入（CF0）",
    roles: ["boss"],
    scope: "global"
  },

  // ── Admin / user administration (C8-D) ────────────────────────────────
  // Gates the `/admin/users/:userId/reset-password` endpoint (reset any
  // user's password back to the initial `000000`). Boss-only: self-reset
  // is rejected at the handler layer — boss must use /auth/password/change
  // to rotate their own password to preserve the "only an admin can
  // demote another user to initial state" invariant.
  "users:admin": {
    label: "用户管理（含密码重置）",
    roles: ["boss"],
    scope: "global"
  },

  // ── Settings mirror (C8-C will map UI keys 1:1 onto routes) ────────────
  "settings:read": {
    label: "设置读取",
    roles: ["boss", "finance", "manager"],
    scope: "global"
  },
  "settings:write": {
    label: "设置写入",
    roles: ["boss", "finance"],
    scope: "global"
  },

  // ── Marketing · coupons + gifts (P5-B3) ────────────────────────────────
  // Coupon / gift template CRUD. Read allows manager+ (they consult active
  // templates when issuing to members at POS). Write stays finance-grade —
  // boss + finance only — because the value_cents / usage_limit fields are
  // revenue-sensitive and sit one hop away from promotional giveaway spend.
  // Scope: `global` (templates are tenant-wide definitions, not store-
  // specific inventory). The `store_scope` column on the row is a DATA
  // filter, not a security filter.
  "coupon:read": {
    label: "优惠券模板查询",
    roles: ["boss", "finance", "manager"],
    scope: "global"
  },
  "coupon:write": {
    label: "优惠券模板创建 / 编辑 / 归档",
    roles: ["boss", "finance"],
    scope: "global"
  },
  "gift:read": {
    label: "礼品模板查询",
    roles: ["boss", "finance", "manager"],
    scope: "global"
  },
  "gift:write": {
    label: "礼品模板创建 / 编辑 / 归档",
    roles: ["boss", "finance"],
    scope: "global"
  },

  // ── P5-B2 · Discount approval workflow ────────────────────────────────
  //
  // Three permissions govern this flow:
  //   discount:request   any cashier-capable role may submit a request.
  //                       Scoped `global` because the request body carries
  //                       the target store_id and the handler derives the
  //                       final store from the caller's own scope when
  //                       absent.  We deliberately do NOT scope this to
  //                       own_store on the middleware — manager of store A
  //                       should never end up requesting against store B
  //                       anyway (the UI is store-local), and forcing a
  //                       ?storeId= param just to satisfy the middleware
  //                       adds friction with zero safety gain.
  //   discount:inbox     read the pending inbox. Manager/finance/boss may
  //                       enter the route; the handler filters rows by
  //                       routed_to_role + role-vs-store scope.
  //   discount:approve   decide (approve/reject) a routed request.  The
  //                       role-vs-routed_to_role match is enforced IN the
  //                       handler (403 if manager tries to approve a
  //                       finance-routed request), not here — the
  //                       permission map governs *route entry*, routing
  //                       correctness is a per-row business rule.
  //                       Boss always qualifies (they can over-approve any
  //                       tier per cashier/settings.ts §discount tier).
  "discount:request": {
    label: "折扣审批 · 申请",
    roles: ["boss", "finance", "manager", "staff"],
    scope: "global"
  },
  "discount:inbox": {
    label: "折扣审批 · 收件箱",
    roles: ["boss", "finance", "manager"],
    scope: "global"
  },
  "discount:approve": {
    label: "折扣审批 · 决策",
    roles: ["boss", "finance", "manager"],
    scope: "global"
  }
};

/**
 * Compile-time key union. Derived from the object literal via an explicit
 * tuple — `keyof typeof PERMISSIONS` would be `string` once we erased the
 * `as const` above, so we enumerate here. Additions: edit both places.
 */
export type PermissionKey =
  | "members:read"
  | "members:write"
  | "orders:read"
  | "orders:write"
  | "orders:void"
  | "pos.refund"
  | "stats:read"
  | "reports:read"
  | "employees:read"
  | "employees:write"
  | "admin:ingest"
  | "users:admin"
  | "settings:read"
  | "settings:write"
  | "coupon:read"
  | "coupon:write"
  | "gift:read"
  | "gift:write"
  | "discount:request"
  | "discount:inbox"
  | "discount:approve";

export function isPermissionKey(k: string): k is PermissionKey {
  return Object.prototype.hasOwnProperty.call(PERMISSIONS, k);
}

/**
 * Look up a permission entry or throw. Keeps noUncheckedIndexedAccess happy
 * without sprinkling `!` everywhere. Throws only for genuine programmer
 * errors — the key type is already constrained at the call site.
 */
function getEntry(key: PermissionKey): PermissionEntry {
  const entry = PERMISSIONS[key];
  if (!entry) {
    throw new Error(`[permissions] missing entry for key: ${key}`);
  }
  return entry;
}

/**
 * Pure role-only check (no scope). Useful for simple cases where the caller
 * has already guaranteed scope match out-of-band.
 */
export function roleCan(role: string, key: PermissionKey): boolean {
  const entry = getEntry(key);
  return (entry.roles as readonly string[]).includes(role);
}

/**
 * Full check: role + scope. Returns a structured result so callers can emit
 * different error codes for "wrong role" vs. "wrong store".
 *
 * @param payload JWT payload (must carry role, storeId, entityIds).
 * @param key     Permission key.
 * @param ctx     Resource scope to compare against (from query/body/url).
 */
export function hasPermission(
  payload: Pick<JwtPayload, "role" | "storeId" | "entityIds">,
  key: PermissionKey,
  ctx?: { storeId?: string | null; entityId?: string | null }
): { ok: true } | { ok: false; code: "ROLE_FORBIDDEN" | "SCOPE_MISMATCH" } {
  const entry = getEntry(key);
  if (!(entry.roles as readonly string[]).includes(payload.role)) {
    return { ok: false, code: "ROLE_FORBIDDEN" };
  }

  if (entry.scope === "global") return { ok: true };

  // Boss has no scope constraint — sees every store/entity.
  if (payload.role === "boss") return { ok: true };

  if (entry.scope === "own_store") {
    const targetStore = ctx?.storeId;
    if (!targetStore) {
      // Caller asked for a scoped permission but gave no resource scope —
      // in route wiring we default to "limit to user's own store". The
      // middleware will surface a ROLE_OK-but-SCOPE_UNKNOWN signal so the
      // handler can filter by payload.storeId rather than hard-fail.
      return { ok: true };
    }
    if (payload.storeId && payload.storeId === targetStore) return { ok: true };
    return { ok: false, code: "SCOPE_MISMATCH" };
  }

  if (entry.scope === "own_entity") {
    const targetEntity = ctx?.entityId;
    if (!targetEntity) return { ok: true };
    if (payload.entityIds?.includes(targetEntity)) return { ok: true };
    return { ok: false, code: "SCOPE_MISMATCH" };
  }

  return { ok: true };
}
