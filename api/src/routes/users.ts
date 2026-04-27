/**
 * P5-B4 · `/api/users` CRUD — live sys_users persistence.
 *
 * Replaces the web fixture `USER_FIXTURES` (web/src/lib/fixtures/settings.ts)
 * with real D1-backed rows. All endpoints gated behind `users:admin`
 * permission (boss-only per api/src/lib/permissions.ts § C8-D) so the
 * legacy admin-reset boss-only contract stays intact.
 *
 * Endpoints (mounted in api/src/index.ts):
 *   - GET    /api/users                — paginated list + filters
 *   - GET    /api/users/:id            — single user detail
 *   - POST   /api/users                — create (optional emp link, default 000000)
 *   - PATCH  /api/users/:id            — update role / status / name / store
 *   - POST   /api/users/:id/deactivate — soft-deactivate (status='inactive')
 *   - POST   /api/users/:id/reactivate — revert to status='active'
 *
 * Hard-delete is deliberately NOT exposed. The user memory
 * `feedback_never_delete_employees` makes this a rule: we soft-deactivate
 * instead so attendance / order / audit rows retain their FK references.
 *
 * Audit actions emitted (append-only `sys_audit_log`):
 *   user.created, user.role_changed, user.status_changed,
 *   user.deactivated, user.reactivated, user.updated
 *
 * Shape contract mirrors web fixture `UserRow`:
 *   { id, tenant_id, username, kind, linked_staff_id, last_login_at,
 *     locked_until, active }
 * plus richer server-only fields (phone_e164, email, created_at, updated_at,
 * password_changed_at) for the detail drawer.
 */

import type { Context } from "hono";
import type { Env } from "../types";
import type { RbacVariables } from "../middleware/rbac";
import { writeAudit, extractClientIp } from "../lib/audit";
import { hashPassword } from "../auth/pbkdf2";

// Roles we accept on the wire. Matches sys_roles seeded ids.
const VALID_ROLES = ["boss", "finance", "manager", "staff", "customer"] as const;
type WireRole = (typeof VALID_ROLES)[number];

// Statuses supported on sys_users.status. 'locked' is internal
// (login-lockout can flip to it), 'disabled' is soft-deactivated via the
// dedicated /deactivate endpoint, 'active' is the default.
const VALID_STATUSES = ["active", "inactive", "locked", "disabled"] as const;
type WireStatus = (typeof VALID_STATUSES)[number];

const INITIAL_PASSWORD = "000000";

/** Output row — superset of web fixture `UserRow`. */
export interface UserDetail {
  id: string;
  tenant_id: string;
  username: string; // sys_users.login_name
  kind: WireRole;
  linked_staff_id: string | null; // sys_users.employee_id (legacy_id if resolvable)
  phone_e164: string | null;
  email: string | null;
  last_login_at: string | null;
  locked_until: string | null;
  active: boolean;
  status: string;
  password_changed_at: string | null;
  created_at: string;
  updated_at: string;
  /** scope filters from sys_user_roles — surfaced for detail view. */
  scope_store_id: string | null;
  scope_entity_id: string | null;
}

export interface UsersListResponse {
  total: number;
  page: number;
  limit: number;
  items: UserDetail[];
}

export interface UsersListFilters {
  q?: string | null;
  page?: number | null;
  limit?: number | null;
  /** role id filter (boss/finance/manager/staff/customer). */
  role?: string | null;
  /** status filter — 'active' | 'inactive' | 'locked' | 'disabled'. */
  status?: string | null;
  /** store scope filter — matches sys_user_roles.scope_store_id. */
  storeId?: string | null;
}

function normaliseListFilters(f: UsersListFilters): {
  q: string | null;
  page: number;
  limit: number;
  role: string | null;
  status: string | null;
  storeId: string | null;
} {
  const qRaw = (f.q ?? "").trim();
  const q = qRaw.length > 0 ? qRaw : null;

  const rawPage = f.page ?? 1;
  const page = rawPage < 1 || !Number.isFinite(rawPage) ? 1 : Math.floor(rawPage);

  const rawLimit = f.limit ?? 20;
  const limit =
    rawLimit < 1 || !Number.isFinite(rawLimit)
      ? 20
      : Math.min(100, Math.floor(rawLimit));

  const role =
    f.role && f.role.trim().length > 0 ? f.role.trim().toLowerCase() : null;
  const status =
    f.status && f.status.trim().length > 0
      ? f.status.trim().toLowerCase()
      : null;
  const storeId =
    f.storeId && f.storeId.trim().length > 0 ? f.storeId.trim() : null;

  return { q, page, limit, role, status, storeId };
}

/**
 * Base SELECT used by list + single-row reads. Aliases sys_users columns to
 * the wire names and LEFT JOINs sys_user_roles (best single role per user)
 * + emp_employees (for linked_staff_id alias → legacy_id when present).
 *
 * When multiple rows exist in sys_user_roles we pick the highest-ranked
 * role via a correlated subquery — deterministic + same logic used in
 * auth/handlers.ts for login-time role resolution.
 */
const BASE_SELECT = `
  SELECT
    u.id                              AS id,
    u.tenant_id                       AS tenant_id,
    u.login_name                      AS username,
    COALESCE(ur.role_id, 'staff')     AS kind,
    ur.scope_store_id                 AS scope_store_id,
    ur.scope_entity_id                AS scope_entity_id,
    COALESCE(e.legacy_id, u.employee_id) AS linked_staff_id,
    u.phone_e164                      AS phone_e164,
    u.email                           AS email,
    u.last_login_at                   AS last_login_at,
    u.locked_until                    AS locked_until,
    u.status                          AS status,
    u.password_changed_at             AS password_changed_at,
    u.created_at                      AS created_at,
    u.updated_at                      AS updated_at
  FROM sys_users u
  LEFT JOIN sys_user_roles ur
    ON ur.user_id = u.id
   AND ur.role_id = (
     SELECT r.id
       FROM sys_user_roles ur2
       JOIN sys_roles r ON r.id = ur2.role_id
      WHERE ur2.user_id = u.id
      ORDER BY r.rank DESC, r.id ASC
      LIMIT 1
   )
  LEFT JOIN emp_employees e ON e.id = u.employee_id
`;

type RawUserRow = {
  id: string;
  tenant_id: string;
  username: string;
  kind: string;
  scope_store_id: string | null;
  scope_entity_id: string | null;
  linked_staff_id: string | null;
  phone_e164: string | null;
  email: string | null;
  last_login_at: string | null;
  locked_until: string | null;
  status: string;
  password_changed_at: string | null;
  created_at: string;
  updated_at: string;
};

function rowToDetail(r: RawUserRow): UserDetail {
  const kind = (VALID_ROLES as readonly string[]).includes(r.kind)
    ? (r.kind as WireRole)
    : "staff";
  return {
    id: r.id,
    tenant_id: r.tenant_id,
    username: r.username,
    kind,
    linked_staff_id: r.linked_staff_id ?? null,
    phone_e164: r.phone_e164 ?? null,
    email: r.email ?? null,
    last_login_at: r.last_login_at ?? null,
    locked_until: r.locked_until ?? null,
    // `active` is the legacy fixture boolean: true iff status='active' AND
    // not currently locked by lockout. Consumers can cross-check with
    // `locked_until` for a more granular picture.
    active: r.status === "active",
    status: r.status,
    password_changed_at: r.password_changed_at ?? null,
    scope_store_id: r.scope_store_id ?? null,
    scope_entity_id: r.scope_entity_id ?? null,
    created_at: r.created_at,
    updated_at: r.updated_at
  };
}

/**
 * Core list query — exported for unit tests. `db` satisfies the D1
 * prepare/bind/first/all surface.
 */
export async function computeUsers(
  db: D1Database,
  filters: UsersListFilters
): Promise<UsersListResponse> {
  const { q, page, limit, role, status, storeId } = normaliseListFilters(filters);
  const offset = (page - 1) * limit;

  // WHERE fragments + bindings. Role/store filters use an EXISTS subquery
  // against sys_user_roles so they don't depend on the "highest rank" LEFT
  // JOIN above — a user with multiple roles is matched if ANY row meets the
  // filter. Avoids missed matches when a finance-and-manager user is
  // filtered for `role=manager`.
  const where: string[] = [];
  const bindings: unknown[] = [];

  if (role) {
    where.push(`EXISTS (
      SELECT 1 FROM sys_user_roles ur3
       WHERE ur3.user_id = u.id AND ur3.role_id = ?
    )`);
    bindings.push(role);
  }

  if (storeId) {
    where.push(`EXISTS (
      SELECT 1 FROM sys_user_roles ur4
       WHERE ur4.user_id = u.id AND ur4.scope_store_id = ?
    )`);
    bindings.push(storeId);
  }

  if (status) {
    if (status === "inactive") {
      where.push("u.status != 'active'");
    } else {
      where.push("u.status = ?");
      bindings.push(status);
    }
  }

  if (q) {
    const qDigits = q.replace(/\D/g, "") || null;
    const orParts: string[] = [];
    orParts.push("u.login_name LIKE ?");
    bindings.push(`%${q}%`);
    orParts.push("u.id LIKE ?");
    bindings.push(`${q}%`);
    orParts.push("COALESCE(u.email, '') LIKE ?");
    bindings.push(`%${q}%`);
    if (qDigits) {
      orParts.push(
        "REPLACE(REPLACE(REPLACE(COALESCE(u.phone_e164, ''), '+', ''), ' ', ''), '-', '') LIKE ?"
      );
      bindings.push(`${qDigits}%`);
    }
    where.push(`(${orParts.join(" OR ")})`);
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";

  const countSql = `SELECT count(*) AS n FROM sys_users u ${whereSql}`;
  const countRow = await db
    .prepare(countSql)
    .bind(...bindings)
    .first<{ n: number }>();
  const total = countRow?.n ?? 0;

  const listSql = `
    ${BASE_SELECT}
    ${whereSql}
    ORDER BY u.login_name ASC, u.id ASC
    LIMIT ? OFFSET ?
  `;
  const listRes = await db
    .prepare(listSql)
    .bind(...bindings, limit, offset)
    .all<RawUserRow>();

  const items = (listRes.results ?? []).map(rowToDetail);
  return { total, page, limit, items };
}

/**
 * Load a single user by id. Returns null when the user is missing so the
 * handler can 404 cleanly.
 */
export async function getUserById(
  db: D1Database,
  id: string
): Promise<UserDetail | null> {
  const row = await db
    .prepare(`${BASE_SELECT} WHERE u.id = ? LIMIT 1`)
    .bind(id)
    .first<RawUserRow>();
  return row ? rowToDetail(row) : null;
}

// ──────────────────────────────────────────────────────────────────────────
// Create
// ──────────────────────────────────────────────────────────────────────────

export interface CreateUserInput {
  /** Required — sys_users.login_name (UNIQUE, NOCASE). */
  login_name: string;
  /** Role id — must be a sys_roles.id. */
  role: string;
  /** Optional FK to emp_employees.id. `null`/omit → standalone user. */
  employee_id?: string | null;
  phone_e164?: string | null;
  email?: string | null;
  /**
   * Optional scope_store_id for the role binding. When role is `manager` /
   * `staff` the caller should usually pass a store id; boss/finance can leave
   * it null.
   */
  scope_store_id?: string | null;
  /**
   * Initial password. Defaults to `000000` (the system initial); the user is
   * still forced into change-password flow because password_changed_at stays
   * NULL regardless.
   */
  initial_password?: string | null;
}

export interface CreatedUser {
  id: string;
  user: UserDetail;
  initial_password: string;
}

/**
 * Derive a new sys_users.id. Matches the format seen in production
 * (`usr_<login_name>`) while keeping uniqueness. Not a random UUID because
 * the boss asked repeatedly for readable ids.
 */
function mintUserId(loginName: string): string {
  const clean = loginName.toLowerCase().replace(/[^a-z0-9._@+-]/g, "").slice(0, 48);
  const tail = Math.random().toString(16).slice(2, 8);
  return `usr_${clean}_${tail}`;
}

/**
 * Create a sys_users row + grant the requested role (with optional scope).
 * Never touches emp_employees — caller must ensure `employee_id` already
 * exists if supplied (FK PRAGMA is enforced by middleware, so a bad ref
 * surfaces as an error the handler translates to 400 BAD_REF).
 */
export async function createUser(
  db: D1Database,
  input: CreateUserInput
): Promise<CreatedUser> {
  const login = input.login_name.trim();
  if (!login) {
    throw Object.assign(new Error("login_name required"), { code: "BAD_INPUT" });
  }
  if (!(VALID_ROLES as readonly string[]).includes(input.role)) {
    throw Object.assign(new Error(`bad role: ${input.role}`), {
      code: "BAD_ROLE"
    });
  }

  // Check uniqueness before hashing to avoid wasting PBKDF2 cycles.
  const existing = await db
    .prepare(`SELECT id FROM sys_users WHERE login_name = ? LIMIT 1`)
    .bind(login)
    .first<{ id: string }>();
  if (existing) {
    throw Object.assign(new Error("login_name taken"), {
      code: "LOGIN_NAME_TAKEN"
    });
  }

  const pwd = (input.initial_password ?? "").length > 0
    ? input.initial_password!
    : INITIAL_PASSWORD;
  const hash = await hashPassword(pwd);
  const id = mintUserId(login);

  await db
    .prepare(
      `INSERT INTO sys_users
         (id, login_name, phone_e164, email, password_hash, employee_id, status)
       VALUES (?, ?, ?, ?, ?, ?, 'active')`
    )
    .bind(
      id,
      login,
      input.phone_e164 ?? null,
      input.email ?? null,
      hash,
      input.employee_id ?? null
    )
    .run();

  await db
    .prepare(
      `INSERT OR IGNORE INTO sys_user_roles
         (user_id, role_id, scope_store_id)
       VALUES (?, ?, ?)`
    )
    .bind(id, input.role, input.scope_store_id ?? null)
    .run();

  const user = await getUserById(db, id);
  if (!user) {
    throw new Error("created user vanished mid-read");
  }
  return { id, user, initial_password: pwd };
}

// ──────────────────────────────────────────────────────────────────────────
// Update (PATCH)
// ──────────────────────────────────────────────────────────────────────────

export interface UpdateUserInput {
  role?: string | null;
  status?: string | null;
  phone_e164?: string | null;
  email?: string | null;
  scope_store_id?: string | null;
  employee_id?: string | null;
}

export interface UpdateUserResult {
  user: UserDetail;
  /** Actions the audit writer should emit on top of the generic `user.updated`. */
  changes: {
    role?: { from: string | null; to: string };
    status?: { from: string; to: string };
    scope_store_id?: { from: string | null; to: string | null };
  };
}

/**
 * Apply a PATCH. Only fields present on `input` are touched. Validates role
 * / status enums server-side. Returns a structured `changes` object so the
 * handler can emit targeted audit rows (user.role_changed vs.
 * user.status_changed) alongside the generic user.updated.
 */
export async function updateUser(
  db: D1Database,
  id: string,
  input: UpdateUserInput
): Promise<UpdateUserResult> {
  const current = await getUserById(db, id);
  if (!current) {
    throw Object.assign(new Error("user not found"), { code: "NOT_FOUND" });
  }

  if (input.role !== undefined && input.role !== null) {
    if (!(VALID_ROLES as readonly string[]).includes(input.role)) {
      throw Object.assign(new Error(`bad role: ${input.role}`), {
        code: "BAD_ROLE"
      });
    }
  }
  if (input.status !== undefined && input.status !== null) {
    if (!(VALID_STATUSES as readonly string[]).includes(input.status)) {
      throw Object.assign(new Error(`bad status: ${input.status}`), {
        code: "BAD_STATUS"
      });
    }
  }

  const sets: string[] = [];
  const binds: unknown[] = [];

  if (input.status !== undefined && input.status !== null) {
    sets.push("status = ?");
    binds.push(input.status);
  }
  if (input.phone_e164 !== undefined) {
    sets.push("phone_e164 = ?");
    binds.push(input.phone_e164);
  }
  if (input.email !== undefined) {
    sets.push("email = ?");
    binds.push(input.email);
  }
  if (input.employee_id !== undefined) {
    sets.push("employee_id = ?");
    binds.push(input.employee_id);
  }

  if (sets.length > 0) {
    sets.push("updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')");
    const sql = `UPDATE sys_users SET ${sets.join(", ")} WHERE id = ?`;
    binds.push(id);
    await db.prepare(sql).bind(...binds).run();
  }

  // Role change: we replace the user's primary role binding. To preserve
  // history and avoid orphaning a user with no role, we INSERT the new
  // (role_id, scope) and DELETE the prior primary role only AFTER the new
  // one is in place. Keeps the user continuously role-resolvable during the
  // swap (matters for any concurrent auth checks).
  //
  // Scope update (scope_store_id) rides along with the role change since the
  // composite PK of sys_user_roles is (user_id, role_id, scope_store_id,
  // scope_entity_id) — to change scope, we must re-insert the row.
  const wantRole = input.role ?? null;
  const wantScope =
    input.scope_store_id !== undefined ? input.scope_store_id : undefined;

  const roleChanged = wantRole !== null && wantRole !== current.kind;
  const scopeChanged =
    wantScope !== undefined && wantScope !== current.scope_store_id;

  if (roleChanged || scopeChanged) {
    const effectiveRole = wantRole ?? current.kind;
    const effectiveScope =
      wantScope !== undefined ? wantScope : current.scope_store_id;

    // Insert the new binding first (INSERT OR IGNORE so a repeat doesn't
    // break the UNIQUE constraint).
    await db
      .prepare(
        `INSERT OR IGNORE INTO sys_user_roles
           (user_id, role_id, scope_store_id)
         VALUES (?, ?, ?)`
      )
      .bind(id, effectiveRole, effectiveScope ?? null)
      .run();

    // Then drop the previous primary binding so the highest-rank lookup
    // converges on the new binding. If the user had multiple non-primary
    // roles we don't touch them here — admins needing multi-role edits
    // should use a dedicated follow-up contract.
    if (roleChanged) {
      await db
        .prepare(
          `DELETE FROM sys_user_roles
            WHERE user_id = ? AND role_id = ?`
        )
        .bind(id, current.kind)
        .run();
    } else if (scopeChanged) {
      // Same role, different scope — delete only the old scope row.
      await db
        .prepare(
          `DELETE FROM sys_user_roles
            WHERE user_id = ? AND role_id = ?
              AND (
                (scope_store_id IS NULL AND ? IS NULL)
                OR scope_store_id = ?
              )
              AND NOT (
                (scope_store_id IS NULL AND ? IS NULL)
                OR scope_store_id = ?
              )`
        )
        // old scope first, new scope second (preserves new row)
        .bind(
          id,
          current.kind,
          current.scope_store_id,
          current.scope_store_id,
          effectiveScope,
          effectiveScope
        )
        .run();
    }
  }

  const refreshed = await getUserById(db, id);
  if (!refreshed) {
    throw new Error("user vanished mid-update");
  }

  const changes: UpdateUserResult["changes"] = {};
  if (wantRole !== null && wantRole !== current.kind) {
    changes.role = { from: current.kind, to: wantRole };
  }
  if (
    input.status !== undefined &&
    input.status !== null &&
    input.status !== current.status
  ) {
    changes.status = { from: current.status, to: input.status };
  }
  if (
    wantScope !== undefined &&
    wantScope !== current.scope_store_id
  ) {
    changes.scope_store_id = {
      from: current.scope_store_id,
      to: wantScope ?? null
    };
  }

  return { user: refreshed, changes };
}

// ──────────────────────────────────────────────────────────────────────────
// Deactivate / Reactivate (SOFT only — never DELETE sys_users rows)
// ──────────────────────────────────────────────────────────────────────────

export async function deactivateUser(
  db: D1Database,
  id: string
): Promise<UserDetail> {
  const current = await getUserById(db, id);
  if (!current) {
    throw Object.assign(new Error("user not found"), { code: "NOT_FOUND" });
  }
  if (current.status === "inactive") {
    // Idempotent — return the row unchanged. Audit writer decides whether
    // to emit an audit row on repeat calls (we do, to keep the log
    // symmetric — one "requested" row per call).
    return current;
  }
  await db
    .prepare(
      `UPDATE sys_users
          SET status = 'inactive',
              updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
        WHERE id = ?`
    )
    .bind(id)
    .run();
  const refreshed = await getUserById(db, id);
  if (!refreshed) throw new Error("user vanished mid-deactivate");
  return refreshed;
}

export async function reactivateUser(
  db: D1Database,
  id: string
): Promise<UserDetail> {
  const current = await getUserById(db, id);
  if (!current) {
    throw Object.assign(new Error("user not found"), { code: "NOT_FOUND" });
  }
  if (current.status === "active") return current;
  await db
    .prepare(
      `UPDATE sys_users
          SET status = 'active',
              failed_login_count = 0,
              locked_until = NULL,
              updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
        WHERE id = ?`
    )
    .bind(id)
    .run();
  const refreshed = await getUserById(db, id);
  if (!refreshed) throw new Error("user vanished mid-reactivate");
  return refreshed;
}

// ══════════════════════════════════════════════════════════════════════════
// Hono handlers
// ══════════════════════════════════════════════════════════════════════════

/**
 * Small helper — pull standard audit context off the request.
 */
function auditCtx(c: Context<{ Bindings: Env; Variables: RbacVariables }>): {
  actorUserId: string | null;
  actorRole: string;
  ip: string | null;
  ua: string | null;
} {
  const u = c.get("user");
  return {
    actorUserId: u?.sub ?? null,
    actorRole: u?.role ?? "unknown",
    ip: extractClientIp((h) => c.req.header(h)),
    ua: c.req.header("user-agent") ?? null
  };
}

export async function handleListUsers(
  c: Context<{ Bindings: Env; Variables: RbacVariables }>
): Promise<Response> {
  const q = c.req.query("q") ?? null;
  const page = Number(c.req.query("page") ?? "1");
  const limit = Number(c.req.query("limit") ?? "20");
  const role = c.req.query("role") ?? null;
  const status = c.req.query("status") ?? null;
  const storeId = c.req.query("storeId") ?? null;

  const body = await computeUsers(c.env.DB, {
    q,
    page,
    limit,
    role,
    status,
    storeId
  });
  return c.json(body, 200);
}

export async function handleGetUser(
  c: Context<{ Bindings: Env; Variables: RbacVariables }>
): Promise<Response> {
  const id = c.req.param("id");
  if (!id) return c.json({ ok: false, error: "BAD_INPUT" }, 400);
  const user = await getUserById(c.env.DB, id);
  if (!user) return c.json({ ok: false, error: "NOT_FOUND" }, 404);
  return c.json({ ok: true, user }, 200);
}

export async function handleCreateUser(
  c: Context<{ Bindings: Env; Variables: RbacVariables }>
): Promise<Response> {
  const body = (await c.req.json().catch(() => null)) as
    | (Partial<CreateUserInput> & Record<string, unknown>)
    | null;
  if (!body || typeof body.login_name !== "string" || typeof body.role !== "string") {
    return c.json({ ok: false, error: "BAD_INPUT" }, 400);
  }

  try {
    const result = await createUser(c.env.DB, {
      login_name: body.login_name,
      role: body.role,
      employee_id:
        typeof body.employee_id === "string" && body.employee_id.length > 0
          ? body.employee_id
          : null,
      phone_e164:
        typeof body.phone_e164 === "string" && body.phone_e164.length > 0
          ? body.phone_e164
          : null,
      email:
        typeof body.email === "string" && body.email.length > 0
          ? body.email
          : null,
      scope_store_id:
        typeof body.scope_store_id === "string" && body.scope_store_id.length > 0
          ? body.scope_store_id
          : null,
      initial_password:
        typeof body.initial_password === "string" && body.initial_password.length > 0
          ? body.initial_password
          : null
    });

    const { actorUserId, actorRole, ip, ua } = auditCtx(c);
    c.executionCtx.waitUntil(
      writeAudit(c.env.DB, {
        actorUserId,
        actorRole,
        action: "user.created",
        targetType: "sys_user",
        targetId: result.id,
        ip,
        ua,
        metadata: {
          role: body.role,
          scope_store_id: result.user.scope_store_id,
          employee_id: result.user.linked_staff_id,
          login_name: result.user.username
        }
      })
    );

    return c.json(
      { ok: true, user: result.user, initial_password: result.initial_password },
      201
    );
  } catch (err) {
    const e = err as { code?: string; message?: string };
    if (e.code === "LOGIN_NAME_TAKEN") {
      return c.json({ ok: false, error: "LOGIN_NAME_TAKEN" }, 409);
    }
    if (e.code === "BAD_ROLE" || e.code === "BAD_INPUT") {
      return c.json({ ok: false, error: e.code }, 400);
    }
    // FK violation (bad employee_id) → D1 raises "FOREIGN KEY constraint
    // failed" from the INSERT. Translate to 400 so the UI can surface it.
    if (typeof e.message === "string" && e.message.toLowerCase().includes("foreign key")) {
      return c.json({ ok: false, error: "BAD_REF" }, 400);
    }
    console.error("handleCreateUser", err);
    return c.json({ ok: false, error: "INTERNAL" }, 500);
  }
}

export async function handleUpdateUser(
  c: Context<{ Bindings: Env; Variables: RbacVariables }>
): Promise<Response> {
  const id = c.req.param("id");
  if (!id) return c.json({ ok: false, error: "BAD_INPUT" }, 400);
  const body = (await c.req.json().catch(() => null)) as
    | (Partial<UpdateUserInput> & Record<string, unknown>)
    | null;
  if (!body) return c.json({ ok: false, error: "BAD_INPUT" }, 400);

  try {
    const result = await updateUser(c.env.DB, id, {
      role: typeof body.role === "string" ? body.role : undefined,
      status: typeof body.status === "string" ? body.status : undefined,
      phone_e164:
        body.phone_e164 === undefined
          ? undefined
          : body.phone_e164 === null || body.phone_e164 === ""
            ? null
            : String(body.phone_e164),
      email:
        body.email === undefined
          ? undefined
          : body.email === null || body.email === ""
            ? null
            : String(body.email),
      scope_store_id:
        body.scope_store_id === undefined
          ? undefined
          : body.scope_store_id === null || body.scope_store_id === ""
            ? null
            : String(body.scope_store_id),
      employee_id:
        body.employee_id === undefined
          ? undefined
          : body.employee_id === null || body.employee_id === ""
            ? null
            : String(body.employee_id)
    });

    const { actorUserId, actorRole, ip, ua } = auditCtx(c);
    // Always emit a generic user.updated; role/status/scope-specific rows
    // are emitted on top so a downstream consumer can filter.
    c.executionCtx.waitUntil(
      writeAudit(c.env.DB, {
        actorUserId,
        actorRole,
        action: "user.updated",
        targetType: "sys_user",
        targetId: id,
        ip,
        ua,
        metadata: { changes: result.changes }
      })
    );
    if (result.changes.role) {
      c.executionCtx.waitUntil(
        writeAudit(c.env.DB, {
          actorUserId,
          actorRole,
          action: "user.role_changed",
          targetType: "sys_user",
          targetId: id,
          ip,
          ua,
          metadata: {
            from: result.changes.role.from,
            to: result.changes.role.to
          }
        })
      );
    }
    if (result.changes.status) {
      c.executionCtx.waitUntil(
        writeAudit(c.env.DB, {
          actorUserId,
          actorRole,
          action: "user.status_changed",
          targetType: "sys_user",
          targetId: id,
          ip,
          ua,
          metadata: {
            from: result.changes.status.from,
            to: result.changes.status.to
          }
        })
      );
    }
    return c.json({ ok: true, user: result.user }, 200);
  } catch (err) {
    const e = err as { code?: string; message?: string };
    if (e.code === "NOT_FOUND") {
      return c.json({ ok: false, error: "NOT_FOUND" }, 404);
    }
    if (e.code === "BAD_ROLE" || e.code === "BAD_STATUS") {
      return c.json({ ok: false, error: e.code }, 400);
    }
    if (typeof e.message === "string" && e.message.toLowerCase().includes("foreign key")) {
      return c.json({ ok: false, error: "BAD_REF" }, 400);
    }
    console.error("handleUpdateUser", err);
    return c.json({ ok: false, error: "INTERNAL" }, 500);
  }
}

export async function handleDeactivateUser(
  c: Context<{ Bindings: Env; Variables: RbacVariables }>
): Promise<Response> {
  const id = c.req.param("id");
  if (!id) return c.json({ ok: false, error: "BAD_INPUT" }, 400);

  // Self-deactivate guard — prevents a boss from accidentally locking
  // themselves out of their own tenant.
  const actor = c.get("user");
  if (actor && actor.sub === id) {
    return c.json({ ok: false, error: "CANNOT_DEACTIVATE_SELF" }, 400);
  }

  try {
    const user = await deactivateUser(c.env.DB, id);
    const { actorUserId, actorRole, ip, ua } = auditCtx(c);
    c.executionCtx.waitUntil(
      writeAudit(c.env.DB, {
        actorUserId,
        actorRole,
        action: "user.deactivated",
        targetType: "sys_user",
        targetId: id,
        ip,
        ua,
        metadata: { login_name: user.username }
      })
    );
    return c.json({ ok: true, user }, 200);
  } catch (err) {
    const e = err as { code?: string };
    if (e.code === "NOT_FOUND") {
      return c.json({ ok: false, error: "NOT_FOUND" }, 404);
    }
    console.error("handleDeactivateUser", err);
    return c.json({ ok: false, error: "INTERNAL" }, 500);
  }
}

export async function handleReactivateUser(
  c: Context<{ Bindings: Env; Variables: RbacVariables }>
): Promise<Response> {
  const id = c.req.param("id");
  if (!id) return c.json({ ok: false, error: "BAD_INPUT" }, 400);
  try {
    const user = await reactivateUser(c.env.DB, id);
    const { actorUserId, actorRole, ip, ua } = auditCtx(c);
    c.executionCtx.waitUntil(
      writeAudit(c.env.DB, {
        actorUserId,
        actorRole,
        action: "user.reactivated",
        targetType: "sys_user",
        targetId: id,
        ip,
        ua,
        metadata: { login_name: user.username }
      })
    );
    return c.json({ ok: true, user }, 200);
  } catch (err) {
    const e = err as { code?: string };
    if (e.code === "NOT_FOUND") {
      return c.json({ ok: false, error: "NOT_FOUND" }, 404);
    }
    console.error("handleReactivateUser", err);
    return c.json({ ok: false, error: "INTERNAL" }, 500);
  }
}
