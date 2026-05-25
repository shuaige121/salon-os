import type { Context, Hono } from "hono";
import type { Env } from "../types";
import { signJwt, verifyJwt, type JwtPayload } from "../auth/jwt";
import { hashPassword, verifyPassword } from "../auth/pbkdf2";

type App = Hono<{ Bindings: Env; Variables: { user: SessionUser } }>;
type Ctx = Context<{ Bindings: Env; Variables: { user: SessionUser } }>;
type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
type RowValue = string | number | null;
type Row = Record<string, RowValue>;
export type SessionUser = {
  id: string;
  role: string;
  name: string;
  loginName: string;
  storeIds: string[];
  entityIds: string[];
  sessionVersion: number;
};

const ALL_ROLES = [
  "owner",
  "area_manager",
  "store_manager",
  "cashier",
  "staff",
  "payroll_admin",
  "accountant"
];

const ROLE_ALIASES: Record<string, string> = {
  boss: "owner",
  finance: "accountant",
  manager: "store_manager"
};

const GLOBAL_STORE_ROLES = new Set(["owner"]);
const LOGIN_FAILURE_LIMIT = 10;
const LOGIN_LOCK_SECONDS = 5 * 60;
const LOGIN_RATE_LIMIT_SECONDS = 5 * 60;
const LOGIN_RATE_LIMIT_MAX = 10;
const MIN_PASSWORD_LENGTH = 10;
const FORBIDDEN_PASSWORDS = new Set(["000000", "123456", "12345678", "password", "Password123"]);

type StoreScope = { all: true; ids: [] } | { all: false; ids: string[] };

type CacheLike = {
  get?: (key: string) => Promise<string | null>;
  put?: (key: string, value: string, options?: { expirationTtl?: number }) => Promise<void>;
  delete?: (key: string) => Promise<void>;
};

function nowIso(): string {
  return new Date().toISOString();
}

function newId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID()}`;
}

function randomTemporaryPassword(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join("");
}

function normalizeRole(role: string | null | undefined): string {
  if (!role) return "";
  return ROLE_ALIASES[role] ?? role;
}

function normalizeStoreIds(ids: Array<string | null | undefined>): string[] {
  return Array.from(
    new Set(
      ids
        .filter((id): id is string => typeof id === "string")
        .map((id) => id.trim())
        .filter(Boolean)
    )
  ).sort();
}

function primaryStoreId(ids: string[]): string | null {
  return ids[0] ?? null;
}

function isGlobalStoreUser(user: SessionUser): boolean {
  return GLOBAL_STORE_ROLES.has(user.role);
}

function requestedStoreId(c: Ctx): string | null {
  return c.req.query("store_id") ?? c.req.query("storeId") ?? null;
}

function scopeForStore(user: SessionUser, storeId: string | null): StoreScope | Response {
  if (isGlobalStoreUser(user)) {
    return storeId ? { all: false, ids: [storeId] } : { all: true, ids: [] };
  }
  if (storeId) {
    return user.storeIds.includes(storeId)
      ? { all: false, ids: [storeId] }
      : new Response(JSON.stringify({ ok: false, error: "SCOPE_MISMATCH" }), {
        status: 403,
        headers: { "content-type": "application/json" }
      });
  }
  if (user.storeIds.length > 0) return { all: false, ids: user.storeIds };
  return new Response(JSON.stringify({ ok: false, error: "STORE_SCOPE_REQUIRED" }), {
    status: 403,
    headers: { "content-type": "application/json" }
  });
}

function storeScopeSql(scope: StoreScope, column: string): { sql: string; values: string[] } {
  if (scope.all) return { sql: "", values: [] };
  if (scope.ids.length === 0) return { sql: " AND 1 = 0", values: [] };
  return { sql: ` AND ${column} IN (${scope.ids.map(() => "?").join(", ")})`, values: scope.ids };
}

function passwordPolicyError(password: string, loginName?: string | null): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) return "PASSWORD_TOO_SHORT";
  if (FORBIDDEN_PASSWORDS.has(password)) return "PASSWORD_TOO_WEAK";
  if (loginName && password.toLowerCase().includes(loginName.toLowerCase())) return "PASSWORD_CONTAINS_LOGIN";
  const classes = [
    /[a-z]/.test(password),
    /[A-Z]/.test(password),
    /\d/.test(password),
    /[^A-Za-z0-9]/.test(password)
  ].filter(Boolean).length;
  return classes >= 3 ? null : "PASSWORD_COMPLEXITY_REQUIRED";
}

function toWebRole(role: string | null | undefined): string {
  switch (normalizeRole(role)) {
    case "owner":
      return "boss";
    case "accountant":
    case "payroll_admin":
      return "finance";
    case "area_manager":
    case "store_manager":
      return "manager";
    case "cashier":
    case "staff":
      return "staff";
    default:
      return "staff";
  }
}

function sessionCookie(c: Ctx, token: string, maxAgeSeconds: number): string {
  const domain = c.env.AUTH_COOKIE_DOMAIN ? `; Domain=${c.env.AUTH_COOKIE_DOMAIN}` : "";
  return `salon_os_session=${encodeURIComponent(token)}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${maxAgeSeconds}${domain}`;
}

function clearSessionCookie(c: Ctx): string {
  const domain = c.env.AUTH_COOKIE_DOMAIN ? `; Domain=${c.env.AUTH_COOKIE_DOMAIN}` : "";
  return `salon_os_session=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0${domain}`;
}

function jsonError(c: Ctx, status: number, error: string, detail?: Json) {
  return c.json({ ok: false, error, detail }, status as 400);
}

async function readBody(c: Ctx): Promise<Record<string, unknown>> {
  const body = await c.req.json().catch(() => ({}));
  return body && typeof body === "object" && !Array.isArray(body)
    ? (body as Record<string, unknown>)
    : {};
}

function str(body: Record<string, unknown>, key: string): string | null {
  const value = body[key];
  if (typeof value === "string" && value.trim().length > 0) return value.trim();
  return null;
}

function strDefault(body: Record<string, unknown>, key: string, fallback: string): string {
  return str(body, key) ?? fallback;
}

function int(body: Record<string, unknown>, key: string, fallback = 0): number {
  const value = body[key];
  if (typeof value === "number" && Number.isFinite(value)) return Math.trunc(value);
  if (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value))) {
    return Math.trunc(Number(value));
  }
  return fallback;
}

function bool01(body: Record<string, unknown>, key: string, fallback = false): number {
  const value = body[key];
  if (typeof value === "boolean") return value ? 1 : 0;
  if (value === 0 || value === 1) return value;
  return fallback ? 1 : 0;
}

function arr(body: Record<string, unknown>, key: string): unknown[] {
  const value = body[key];
  return Array.isArray(value) ? value : [];
}

function jsonText(value: unknown): string {
  return JSON.stringify(value ?? null);
}

function bindValue(value: unknown): RowValue {
  if (value === undefined || value === null) return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "boolean") return value ? 1 : 0;
  if (typeof value === "string") return value;
  return JSON.stringify(value);
}

async function insertRow(c: Ctx, table: string, row: Record<string, unknown>): Promise<Row> {
  const entries = Object.entries(row).filter(([, value]) => value !== undefined);
  const cols = entries.map(([key]) => key);
  const placeholders = cols.map(() => "?").join(", ");
  const sql = `INSERT INTO ${table} (${cols.join(", ")}) VALUES (${placeholders})`;
  await c.env.DB.prepare(sql)
    .bind(...entries.map(([, value]) => bindValue(value)))
    .run();
  return row as Row;
}

async function patchRow(
  c: Ctx,
  table: string,
  id: string,
  row: Record<string, unknown>
): Promise<void> {
  const entries = Object.entries(row).filter(([, value]) => value !== undefined);
  if (entries.length === 0) return;
  const setSql = entries.map(([key]) => `${key} = ?`).join(", ");
  await c.env.DB.prepare(`UPDATE ${table} SET ${setSql}, updated_at = ? WHERE id = ?`)
    .bind(...entries.map(([, value]) => bindValue(value)), nowIso(), id)
    .run();
}

async function first<T extends Row>(c: Ctx, sql: string, ...values: unknown[]): Promise<T | null> {
  return (
    (await c.env.DB.prepare(sql)
      .bind(...values.map(bindValue))
      .first<T>()) ?? null
  );
}

async function all<T extends Row>(c: Ctx, sql: string, ...values: unknown[]): Promise<T[]> {
  const res = await c.env.DB.prepare(sql)
    .bind(...values.map(bindValue))
    .all<T>();
  return res.results ?? [];
}

function cache(c: Ctx): CacheLike {
  return c.env.CACHE as unknown as CacheLike;
}

function clientIp(c: Ctx): string {
  return (
    c.req.header("cf-connecting-ip") ??
    c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown"
  );
}

function loginRateKey(loginName: string, ip: string): string {
  const login = loginName.toLowerCase().replace(/[^a-z0-9._@+-]/g, "_").slice(0, 80);
  const addr = ip.replace(/[^a-zA-Z0-9:._-]/g, "_").slice(0, 80);
  return `lean:auth:login:${login}:${addr}`;
}

async function readLoginFailures(c: Ctx, key: string): Promise<number> {
  try {
    const raw = await cache(c).get?.(key);
    const count = raw ? Number(raw) : 0;
    return Number.isFinite(count) ? count : 0;
  } catch {
    return 0;
  }
}

async function bumpLoginFailures(c: Ctx, key: string): Promise<number> {
  const next = (await readLoginFailures(c, key)) + 1;
  try {
    await cache(c).put?.(key, String(next), { expirationTtl: LOGIN_RATE_LIMIT_SECONDS });
  } catch {
    /* D1 account lockout remains the authoritative fallback. */
  }
  return next;
}

async function clearLoginFailures(c: Ctx, key: string): Promise<void> {
  try {
    await cache(c).delete?.(key);
  } catch {
    /* ignore */
  }
}

function readCookie(header: string | undefined, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq < 0) continue;
    if (part.slice(0, eq).trim() !== name) continue;
    const raw = part.slice(eq + 1).trim();
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }
  return null;
}

async function resolveUser(c: Ctx): Promise<SessionUser | null> {
  const secret = c.env.JWT_SECRET;
  if (!secret) return null;
  const auth = c.req.header("authorization") ?? "";
  const bearer = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : null;
  const cookie = readCookie(c.req.header("cookie"), "salon_os_session");
  const token = bearer || cookie;
  if (!token) return null;
  const payload = await verifyJwt(token, secret);
  if (!payload) return null;
  const row = await first<{
    id: string;
    login_name: string;
    display_name: string;
    status: string;
    session_version: number;
  }>(
    c,
    "SELECT id, login_name, display_name, status, session_version FROM users WHERE id = ?",
    payload.sub
  );
  if (!row || row.status !== "active") return null;
  if (Number(payload.sessionVersion) !== Number(row.session_version)) return null;
  const storeIds = normalizeStoreIds([...(payload.storeIds ?? []), payload.storeId]);
  return {
    id: row.id,
    role: normalizeRole(payload.lean_role ?? payload.role),
    name: row.display_name || payload.name,
    loginName: row.login_name || payload.login_name,
    storeIds,
    entityIds: payload.entityIds ?? [],
    sessionVersion: Number(row.session_version)
  };
}

function splitCsv(raw: string | undefined | null): string[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function can(user: SessionUser, roles: string[]): boolean {
  return user.role === "owner" || roles.includes(user.role);
}

async function guard(c: Ctx, roles: string[]): Promise<SessionUser | Response> {
  const user = await resolveUser(c);
  if (!user) return jsonError(c, 401, "UNAUTHORIZED");
  c.set("user", user);
  if (!can(user, roles)) return jsonError(c, 403, "ROLE_FORBIDDEN");
  return user;
}

function storeAllowed(user: SessionUser, storeId: string | null): boolean {
  if (isGlobalStoreUser(user)) return true;
  if (!storeId) return false;
  return user.storeIds.includes(storeId);
}

async function audit(
  c: Ctx,
  input: {
    action: string;
    subjectType: string;
    subjectId?: string | null;
    storeId?: string | null;
    entityId?: string | null;
    oldJson?: unknown;
    newJson?: unknown;
    reason?: string | null;
  }
): Promise<void> {
  const user = c.get("user");
  await c.env.DB.prepare(
    `INSERT INTO audit_logs
       (actor_user_id, actor_role, actor_ip, action, subject_type, subject_id,
        entity_id, store_id, old_json, new_json, reason, request_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      user?.id ?? null,
      user?.role ?? null,
      c.req.header("cf-connecting-ip") ?? c.req.header("x-forwarded-for") ?? null,
      input.action,
      input.subjectType,
      input.subjectId ?? null,
      input.entityId ?? null,
      input.storeId ?? null,
      input.oldJson === undefined ? null : jsonText(input.oldJson),
      input.newJson === undefined ? null : jsonText(input.newJson),
      input.reason ?? null,
      c.req.header("x-request-id") ?? null
    )
    .run();
}

function percent(amountCents: number, bps: number): number {
  return Math.round((amountCents * bps) / 10000);
}

function gstCents(netCents: number, gstMode: string | null, gstRateBps: number): number {
  if (gstMode === "exempt" || gstRateBps <= 0) return 0;
  if (gstMode === "exclusive") return percent(netCents, gstRateBps);
  return netCents - Math.round((netCents * 10000) / (10000 + gstRateBps));
}

async function currentGstRate(c: Ctx): Promise<number> {
  const row = await first<{ value_json: string }>(
    c,
    "SELECT value_json FROM settings WHERE key = 'gst_rate_bps' AND scope_type = 'global' LIMIT 1"
  );
  if (!row) return 900;
  const parsed = Number(JSON.parse(row.value_json));
  return Number.isFinite(parsed) ? parsed : 900;
}

async function recalcOrder(c: Ctx, orderId: string): Promise<Row | null> {
  const items = await all<{
    gross_cents: number;
    discount_cents: number;
    net_cents: number;
    gst_cents: number;
    status: string;
  }>(c, "SELECT gross_cents, discount_cents, net_cents, gst_cents, status FROM order_items WHERE order_id = ?", orderId);
  const payments = await all<{ amount_cents: number }>(
    c,
    "SELECT amount_cents FROM payments WHERE order_id = ? AND status = 'posted'",
    orderId
  );
  const active = items.filter((item) => item.status !== "voided");
  const subtotal = active.reduce((sum, item) => sum + Number(item.gross_cents), 0);
  const itemDiscount = active.reduce((sum, item) => sum + Number(item.discount_cents), 0);
  const taxable = active.reduce((sum, item) => sum + Number(item.net_cents), 0);
  const gst = active.reduce((sum, item) => sum + Number(item.gst_cents), 0);
  // Prices are GST-inclusive by default in the lean salon model. `gst_cents`
  // is the tax component for reporting, not an amount added on top of POS
  // line totals. If a future item needs exclusive GST, add a line_total_cents
  // snapshot column rather than inferring it here.
  const total = active.reduce((sum, item) => sum + Number(item.net_cents), 0);
  const paid = payments.reduce((sum, payment) => sum + Number(payment.amount_cents), 0);
  const balance = Math.max(0, total - paid);
  await c.env.DB.prepare(
    `UPDATE orders
     SET subtotal_cents = ?, item_discount_cents = ?, taxable_amount_cents = ?,
         gst_cents = ?, total_cents = ?, paid_cents = ?, balance_due_cents = ?,
         updated_at = ?
     WHERE id = ?`
  )
    .bind(subtotal, itemDiscount, taxable, gst, total, paid, balance, nowIso(), orderId)
    .run();
  return first<Row>(c, "SELECT * FROM orders WHERE id = ?", orderId);
}

async function createCommissionForItem(
  c: Ctx,
  order: { id: string; store_id: string; business_date: string },
  item: { id: string; staff_id: string | null; net_cents: number; commission_eligible: number }
): Promise<void> {
  if (!item.staff_id || !item.commission_eligible) return;
  const rule = await first<{
    id: string;
    rule_type: string;
    rate_bps: number;
    fixed_amount_cents: number;
  }>(
    c,
    `SELECT id, rule_type, rate_bps, fixed_amount_cents
     FROM commission_rules
     WHERE is_active = 1
       AND (scope_type = 'group' OR (scope_type = 'store' AND scope_id = ?)
            OR (scope_type = 'staff' AND scope_id = ?))
       AND effective_from <= ?
       AND (effective_to IS NULL OR effective_to >= ?)
     ORDER BY CASE scope_type WHEN 'staff' THEN 1 WHEN 'store' THEN 2 ELSE 3 END
     LIMIT 1`,
    order.store_id,
    item.staff_id,
    order.business_date,
    order.business_date
  );
  const rateBps = Number(rule?.rate_bps ?? 0);
  const fixed = Number(rule?.fixed_amount_cents ?? 0);
  const commission = rule?.rule_type === "fixed" ? fixed : percent(item.net_cents, rateBps);
  await insertRow(c, "commission_entries", {
    id: newId("com"),
    order_id: order.id,
    order_item_id: item.id,
    staff_id: item.staff_id,
    store_id: order.store_id,
    business_date: order.business_date,
    rule_id: rule?.id ?? null,
    base_amount_cents: item.net_cents,
    rate_bps: rateBps,
    fixed_amount_cents: fixed,
    commission_cents: commission,
    status: "draft",
    calc_json: jsonText({ source: "order_item" }),
    created_at: nowIso(),
    updated_at: nowIso()
  });
}

async function listTable(c: Ctx, table: string, order = "created_at DESC") {
  const limit = Math.min(Number(c.req.query("limit") ?? 100), 500);
  return all<Row>(c, `SELECT * FROM ${table} ORDER BY ${order} LIMIT ?`, limit);
}

function registerAuth(app: App): void {
  const handleLogin = async (c: Ctx) => {
    const body = await readBody(c);
    const loginName = str(body, "login_name");
    const password = str(body, "password");
    if (!loginName || !password) return jsonError(c, 422, "LOGIN_NAME_AND_PASSWORD_REQUIRED");
    const rateKey = loginRateKey(loginName, clientIp(c));
    const currentFailures = await readLoginFailures(c, rateKey);
    if (currentFailures >= LOGIN_RATE_LIMIT_MAX) {
      c.header("Retry-After", String(LOGIN_RATE_LIMIT_SECONDS));
      return jsonError(c, 429, "TOO_MANY_ATTEMPTS");
    }
    const user = await first<{
      id: string;
      login_name: string;
      display_name: string;
      password_hash: string;
      status: string;
      password_changed_at: string | null;
      session_version: number;
      failed_login_count: number;
      locked_until: string | null;
    }>(
      c,
      `SELECT id, login_name, display_name, password_hash, status,
              password_changed_at, session_version, failed_login_count, locked_until
       FROM users WHERE login_name = ?`,
      loginName
    );
    if (!user) {
      await bumpLoginFailures(c, rateKey);
      return jsonError(c, 401, "INVALID_LOGIN");
    }
    if (user.status !== "active") return jsonError(c, 401, "INVALID_LOGIN");
    if (user.locked_until && Date.parse(user.locked_until) > Date.now()) {
      c.header("Retry-After", String(Math.max(1, Math.ceil((Date.parse(user.locked_until) - Date.now()) / 1000))));
      return jsonError(c, 429, "ACCOUNT_LOCKED");
    }
    const ok = await verifyPassword(password, user.password_hash);
    if (!ok) {
      const failures = Number(user.failed_login_count) + 1;
      const lockedUntil =
        failures >= LOGIN_FAILURE_LIMIT
          ? new Date(Date.now() + LOGIN_LOCK_SECONDS * 1000).toISOString()
          : null;
      await c.env.DB.prepare(
        "UPDATE users SET failed_login_count = ?, locked_until = ?, updated_at = ? WHERE id = ?"
      )
        .bind(failures, lockedUntil, nowIso(), user.id)
        .run();
      const rateFailures = await bumpLoginFailures(c, rateKey);
      if (lockedUntil || rateFailures >= LOGIN_RATE_LIMIT_MAX) {
        c.header("Retry-After", String(LOGIN_LOCK_SECONDS));
        return jsonError(c, 429, "TOO_MANY_ATTEMPTS");
      }
      return jsonError(c, 401, "INVALID_LOGIN");
    }
    const roles = await all<{ role: string; scope_type: string; scope_id: string | null }>(
      c,
      `SELECT role, scope_type, scope_id
       FROM user_roles
       WHERE user_id = ? AND (expires_at IS NULL OR expires_at > ?)
       ORDER BY CASE role
         WHEN 'owner' THEN 100
         WHEN 'area_manager' THEN 80
         WHEN 'store_manager' THEN 70
         WHEN 'payroll_admin' THEN 60
         WHEN 'accountant' THEN 50
         WHEN 'cashier' THEN 40
         WHEN 'staff' THEN 10
         ELSE 0
       END DESC`,
      user.id,
      nowIso()
    );
    const role = normalizeRole(roles[0]?.role ?? "staff");
    const webRole = toWebRole(role);
    const storeAccess = await all<{ store_id: string }>(
      c,
      "SELECT store_id FROM user_store_access WHERE user_id = ?",
      user.id
    );
    const storeIds = normalizeStoreIds(storeAccess.map((row) => row.store_id));
    const entityIds = roles
      .filter((row) => row.scope_type === "entity" && row.scope_id)
      .map((row) => row.scope_id as string);
    const iat = Math.floor(Date.now() / 1000);
    const payload: JwtPayload = {
      sub: user.id,
      role: webRole,
      lean_role: role,
      name: user.display_name,
      login_name: user.login_name,
      storeId: primaryStoreId(storeIds),
      storeIds,
      entityIds,
      sessionVersion: Number(user.session_version),
      iat,
      exp: iat + 60 * 60 * 12
    };
    const secret = c.env.JWT_SECRET;
    if (!secret) return jsonError(c, 500, "JWT_SECRET_MISSING");
    const token = await signJwt(payload, secret);
    await c.env.DB.prepare(
      "UPDATE users SET failed_login_count = 0, locked_until = NULL, last_login_at = ?, updated_at = ? WHERE id = ?"
    )
      .bind(nowIso(), nowIso(), user.id)
      .run();
    await clearLoginFailures(c, rateKey);
    c.header("set-cookie", sessionCookie(c, token, 60 * 60 * 12));
    c.set("user", {
      id: user.id,
      role,
      name: user.display_name,
      loginName: user.login_name,
      storeIds,
      entityIds,
      sessionVersion: Number(user.session_version)
    });
    await audit(c, {
      action: "auth.login_success",
      subjectType: "user",
      subjectId: user.id
    });
    return c.json({
      ok: true,
      user: { id: user.id, login_name: user.login_name, display_name: user.display_name },
      role: webRole,
      lean_role: role,
      session: {
        userId: user.id,
        role: webRole,
        name: user.display_name,
        login_name: user.login_name,
        storeId: primaryStoreId(storeIds),
        storeIds,
        entityIds
      },
      store_access: storeAccess,
      must_change_password: !user.password_changed_at,
      mustChangePassword: !user.password_changed_at
    });
  };

  app.post("/api/auth/login", handleLogin);
  app.post("/auth/login", handleLogin);

  const handleMe = async (c: Ctx) => {
    const user = await guard(c, ALL_ROLES);
    if (user instanceof Response) return user;
    return c.json({
      ok: true,
      session: {
        userId: user.id,
        role: toWebRole(user.role),
        name: user.name,
        login_name: user.loginName,
        storeId: primaryStoreId(user.storeIds),
        storeIds: user.storeIds,
        entityIds: user.entityIds
      }
    });
  };

  app.get("/api/auth/me", handleMe);
  app.get("/auth/me", handleMe);

  const handleChangePassword = async (c: Ctx) => {
    const user = await guard(c, ALL_ROLES);
    if (user instanceof Response) return user;
    const body = await readBody(c);
    const current = str(body, "current_password") ?? str(body, "currentPassword");
    const next = str(body, "new_password") ?? str(body, "newPassword");
    const confirm = str(body, "confirm_password") ?? str(body, "confirmPassword") ?? next;
    if (!current || !next || next !== confirm) return jsonError(c, 422, "PASSWORD_CONFIRMATION_FAILED");
    const policyError = passwordPolicyError(next, user.loginName);
    if (policyError) return jsonError(c, 422, policyError);
    const row = await first<{ password_hash: string; session_version: number }>(
      c,
      "SELECT password_hash, session_version FROM users WHERE id = ?",
      user.id
    );
    if (!row || !(await verifyPassword(current, row.password_hash))) {
      return jsonError(c, 403, "CURRENT_PASSWORD_INVALID");
    }
    if (await verifyPassword(next, row.password_hash)) return jsonError(c, 422, "PASSWORD_REUSE_FORBIDDEN");
    const passwordHash = await hashPassword(next);
    const changedAt = nowIso();
    const nextSessionVersion = Number(row.session_version) + 1;
    await c.env.DB.prepare(
      `UPDATE users
       SET password_hash = ?, password_changed_at = ?, session_version = ?,
           failed_login_count = 0, locked_until = NULL, updated_at = ?
       WHERE id = ?`
    )
      .bind(passwordHash, changedAt, nextSessionVersion, changedAt, user.id)
      .run();
    const iat = Math.floor(Date.now() / 1000);
    const secret = c.env.JWT_SECRET;
    if (secret) {
      const token = await signJwt(
        {
          sub: user.id,
          role: toWebRole(user.role),
          lean_role: user.role,
          name: user.name,
          login_name: user.loginName,
          storeId: primaryStoreId(user.storeIds),
          storeIds: user.storeIds,
          entityIds: user.entityIds,
          sessionVersion: nextSessionVersion,
          iat,
          exp: iat + 60 * 60 * 12
        },
        secret
      );
      c.header("set-cookie", sessionCookie(c, token, 60 * 60 * 12));
    }
    await audit(c, { action: "auth.password_changed", subjectType: "user", subjectId: user.id });
    return c.json({ ok: true, password_changed_at: changedAt });
  };

  app.post("/api/auth/change-password", handleChangePassword);
  app.post("/auth/password/change", handleChangePassword);

  const handleLogout = async (c: Ctx) => {
    c.header("set-cookie", clearSessionCookie(c));
    return c.json({ ok: true });
  };

  app.post("/api/auth/logout", handleLogout);
  app.post("/auth/logout", handleLogout);
}

function registerDashboard(app: App): void {
  app.get("/api/stats", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "store_manager", "payroll_admin", "accountant"]);
    if (user instanceof Response) return user;
    const requestedStoreId = c.req.query("storeId") ?? null;
    const scope = scopeForStore(user, requestedStoreId);
    if (scope instanceof Response) return scope;
    const orderScope = storeScopeSql(scope, "store_id");
    const customerScope = storeScopeSql(scope, "home_store_id");
    const membersTotal = await first<{ n: number }>(
      c,
      `SELECT COUNT(*) AS n FROM customers WHERE status = 'active'${customerScope.sql}`,
      ...customerScope.values
    );
    const membersActive30d = await first<{ n: number }>(
      c,
      `SELECT COUNT(*) AS n FROM customers
        WHERE status = 'active'
          AND updated_at >= datetime('now', '-30 days')${customerScope.sql}`,
      ...customerScope.values
    );
    const ordersToday = await first<{ n: number }>(
      c,
      `SELECT COUNT(*) AS n FROM orders
        WHERE business_date = date('now', '+8 hours')
          AND status IN ('closed', 'unpaid')${orderScope.sql}`,
      ...orderScope.values
    );
    const ordersThisMonth = await first<{ n: number }>(
      c,
      `SELECT COUNT(*) AS n FROM orders
        WHERE business_date >= date('now', '+8 hours', 'start of month')
          AND business_date <= date('now', '+8 hours')
          AND status IN ('closed', 'unpaid')${orderScope.sql}`,
      ...orderScope.values
    );
    const revenueToday = await first<{ n: number }>(
      c,
      `SELECT COALESCE(SUM(total_cents), 0) AS n FROM orders
        WHERE business_date = date('now', '+8 hours')
          AND status = 'closed'${orderScope.sql}`,
      ...orderScope.values
    );
    const revenueThisMonth = await first<{ n: number }>(
      c,
      `SELECT COALESCE(SUM(total_cents), 0) AS n FROM orders
        WHERE business_date >= date('now', '+8 hours', 'start of month')
          AND business_date <= date('now', '+8 hours')
          AND status = 'closed'${orderScope.sql}`,
      ...orderScope.values
    );
    return c.json({
      members_total: membersTotal?.n ?? 0,
      members_active_30d: membersActive30d?.n ?? 0,
      orders_today: ordersToday?.n ?? 0,
      orders_this_month: ordersThisMonth?.n ?? 0,
      revenue_today_cents: String(revenueToday?.n ?? 0),
      revenue_this_month_cents: String(revenueThisMonth?.n ?? 0)
    });
  });

  app.get("/api/tenant/summary", async (c) => {
    const user = await guard(c, ALL_ROLES);
    if (user instanceof Response) return user;
    const entity = await first<{ id: string; legal_name: string; trading_name: string | null }>(
      c,
      "SELECT id, legal_name, trading_name FROM entities WHERE status = 'active' ORDER BY created_at LIMIT 1"
    );
    const stores = await all<{ id: string; name: string }>(
      c,
      "SELECT id, display_name AS name FROM stores WHERE status = 'active' ORDER BY display_name ASC, id ASC"
    );
    return c.json({
      tenantId: entity?.id ?? "ent_main",
      tenantName: entity?.trading_name ?? entity?.legal_name ?? "Salon OS",
      storeCount: stores.length,
      stores
    });
  });

  app.get("/api/dashboard", async (c) => {
    const user = await guard(c, ALL_ROLES);
    if (user instanceof Response) return user;
    const date = c.req.query("date") ?? new Date().toISOString().slice(0, 10);
    const scope = scopeForStore(user, requestedStoreId(c));
    if (scope instanceof Response) return scope;
    const storeClause = scope.all
      ? { sql: "1 = 1", values: [] as string[] }
      : { sql: `store_id IN (${scope.ids.map(() => "?").join(", ")})`, values: scope.ids };
    const sales = await first<{ total: number; paid: number }>(
      c,
      `SELECT COALESCE(SUM(total_cents), 0) AS total, COALESCE(SUM(paid_cents), 0) AS paid
       FROM orders WHERE ${storeClause.sql} AND business_date = ? AND status != 'voided'`,
      ...storeClause.values,
      date
    );
    const appointments = await first<{ count: number }>(
      c,
      `SELECT COUNT(*) AS count FROM appointments WHERE ${storeClause.sql} AND start_at >= ? AND start_at < ?`,
      ...storeClause.values,
      `${date}T00:00:00.000Z`,
      `${date}T23:59:59.999Z`
    );
    const unpaid = await first<{ count: number }>(
      c,
      `SELECT COUNT(*) AS count FROM orders WHERE ${storeClause.sql} AND business_date = ? AND balance_due_cents > 0`,
      ...storeClause.values,
      date
    );
    const missingClock = await first<{ count: number }>(
      c,
      `SELECT COUNT(*) AS count FROM attendance_days WHERE ${storeClause.sql} AND work_date = ? AND status = 'incomplete'`,
      ...storeClause.values,
      date
    );
    return c.json({
      ok: true,
      date,
      store_id: scope.all ? null : primaryStoreId(scope.ids),
      store_ids: scope.all ? null : scope.ids,
      appointments_today: appointments?.count ?? 0,
      sales_today_cents: sales?.total ?? 0,
      paid_today_cents: sales?.paid ?? 0,
      unpaid_orders_count: unpaid?.count ?? 0,
      missing_clock_out_alerts: missingClock?.count ?? 0
    });
  });
}

function registerAppointments(app: App): void {
  app.get("/api/appointments", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "store_manager", "cashier", "staff"]);
    if (user instanceof Response) return user;
    const scope = scopeForStore(user, requestedStoreId(c));
    if (scope instanceof Response) return scope;
    const storeScope = storeScopeSql(scope, "a.store_id");
    const rows = await all<Row>(
      c,
      `SELECT a.*, c.display_name AS customer_name
       FROM appointments a
       LEFT JOIN customers c ON c.id = a.customer_id
       WHERE 1 = 1${storeScope.sql}
       ORDER BY a.start_at ASC LIMIT 500`,
      ...storeScope.values
    );
    return c.json({ ok: true, appointments: rows });
  });

  app.get("/api/appointments/availability", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "store_manager", "cashier"]);
    if (user instanceof Response) return user;
    const storeId = c.req.query("store_id") ?? primaryStoreId(user.storeIds);
    const staffId = c.req.query("staff_id") ?? null;
    const startAt = c.req.query("start_at") ?? null;
    const duration = Number(c.req.query("duration_minutes") ?? 60);
    if (!storeAllowed(user, storeId)) return jsonError(c, 403, "SCOPE_MISMATCH");
    if (!storeId || !startAt || !staffId) return jsonError(c, 422, "STORE_STAFF_START_REQUIRED");
    const endAt = new Date(new Date(startAt).getTime() + duration * 60_000).toISOString();
    const conflicts = await all<Row>(
      c,
      `SELECT appointment_id, staff_id, duration_minutes
       FROM appointment_services s
       JOIN appointments a ON a.id = s.appointment_id
       WHERE a.store_id = ? AND s.staff_id = ?
         AND a.status NOT IN ('cancelled', 'no_show', 'completed')
         AND ? < a.end_at AND ? > a.start_at`,
      storeId,
      staffId,
      startAt,
      endAt
    );
    const blocks = await all<Row>(
      c,
      `SELECT * FROM staff_time_blocks
       WHERE store_id = ? AND staff_id = ? AND ? < end_at AND ? > start_at`,
      storeId,
      staffId,
      startAt,
      endAt
    );
    return c.json({ ok: true, available: conflicts.length === 0 && blocks.length === 0, conflicts, blocks, end_at: endAt });
  });

  app.post("/api/appointments", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "store_manager", "cashier"]);
    if (user instanceof Response) return user;
    const body = await readBody(c);
    const storeId = str(body, "store_id") ?? primaryStoreId(user.storeIds);
    const startAt = str(body, "start_at");
    const services = arr(body, "services") as Record<string, unknown>[];
    if (!storeId || !startAt || services.length === 0) return jsonError(c, 422, "STORE_START_SERVICES_REQUIRED");
    if (!storeAllowed(user, storeId)) return jsonError(c, 403, "SCOPE_MISMATCH");
    const duration = services.reduce((sum, item) => sum + Number(item.duration_minutes ?? 60), 0);
    const endAt = new Date(new Date(startAt).getTime() + duration * 60_000).toISOString();
    const id = newId("appt");
    const appointment = await insertRow(c, "appointments", {
      id,
      store_id: storeId,
      customer_id: str(body, "customer_id"),
      walk_in_name: str(body, "walk_in_name"),
      walk_in_phone: str(body, "walk_in_phone"),
      start_at: startAt,
      end_at: endAt,
      status: body["status"] === "confirmed" ? "confirmed" : "booked",
      source: strDefault(body, "source", "phone"),
      notes: str(body, "notes"),
      created_by: user.id,
      confirmed_at: body["status"] === "confirmed" ? nowIso() : null,
      created_at: nowIso(),
      updated_at: nowIso()
    });
    for (let i = 0; i < services.length; i++) {
      const service = services[i]!;
      await insertRow(c, "appointment_services", {
        id: newId("apptsrv"),
        appointment_id: id,
        service_id: bindValue(service.service_id),
        service_name_snapshot: bindValue(service.service_name_snapshot ?? service.name ?? "Service"),
        staff_id: bindValue(service.staff_id),
        duration_minutes: Number(service.duration_minutes ?? 60),
        price_cents: Number(service.price_cents ?? 0),
        sort_order: i,
        status: "booked",
        created_at: nowIso(),
        updated_at: nowIso()
      });
    }
    await audit(c, { action: "appointment.create", subjectType: "appointment", subjectId: id, storeId, newJson: appointment });
    return c.json({ ok: true, appointment: await first<Row>(c, "SELECT * FROM appointments WHERE id = ?", id) }, 201);
  });

  app.get("/api/appointments/:id", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "store_manager", "cashier", "staff"]);
    if (user instanceof Response) return user;
    const id = c.req.param("id");
    const appointment = await first<Row>(c, "SELECT * FROM appointments WHERE id = ?", id);
    if (!appointment) return jsonError(c, 404, "NOT_FOUND");
    if (!storeAllowed(user, appointment.store_id as string)) return jsonError(c, 403, "SCOPE_MISMATCH");
    const services = await all<Row>(c, "SELECT * FROM appointment_services WHERE appointment_id = ? ORDER BY sort_order", id);
    const auditRows = await all<Row>(
      c,
      "SELECT * FROM audit_logs WHERE subject_type = 'appointment' AND subject_id = ? ORDER BY occurred_at DESC LIMIT 50",
      id
    );
    return c.json({ ok: true, appointment, services, audit: auditRows });
  });

  app.patch("/api/appointments/:id", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "store_manager", "cashier"]);
    if (user instanceof Response) return user;
    const id = c.req.param("id");
    const existing = await first<Row>(c, "SELECT * FROM appointments WHERE id = ?", id);
    if (!existing) return jsonError(c, 404, "NOT_FOUND");
    if (!storeAllowed(user, existing.store_id as string)) return jsonError(c, 403, "SCOPE_MISMATCH");
    const body = await readBody(c);
    await patchRow(c, "appointments", id, {
      start_at: str(body, "start_at") ?? undefined,
      end_at: str(body, "end_at") ?? undefined,
      notes: str(body, "notes") ?? undefined
    });
    const updated = await first<Row>(c, "SELECT * FROM appointments WHERE id = ?", id);
    await audit(c, { action: "appointment.update", subjectType: "appointment", subjectId: id, storeId: existing.store_id as string, oldJson: existing, newJson: updated });
    return c.json({ ok: true, appointment: updated });
  });

  app.patch("/api/appointments/:id/status", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "store_manager", "cashier"]);
    if (user instanceof Response) return user;
    const id = c.req.param("id");
    const body = await readBody(c);
    const status = str(body, "status");
    if (!status || !["booked", "confirmed", "checked_in", "completed", "cancelled", "no_show"].includes(status)) {
      return jsonError(c, 422, "INVALID_STATUS");
    }
    const existing = await first<Row>(c, "SELECT * FROM appointments WHERE id = ?", id);
    if (!existing) return jsonError(c, 404, "NOT_FOUND");
    if (!storeAllowed(user, existing.store_id as string)) return jsonError(c, 403, "SCOPE_MISMATCH");
    const reason = str(body, "reason");
    if (status === "cancelled" && !reason) return jsonError(c, 422, "REASON_REQUIRED");
    await patchRow(c, "appointments", id, {
      status,
      confirmed_at: status === "confirmed" ? nowIso() : undefined,
      checked_in_at: status === "checked_in" ? nowIso() : undefined,
      cancelled_at: status === "cancelled" ? nowIso() : undefined,
      cancelled_by: status === "cancelled" ? user.id : undefined,
      cancel_reason: status === "cancelled" ? reason : undefined
    });
    const updated = await first<Row>(c, "SELECT * FROM appointments WHERE id = ?", id);
    await audit(c, { action: status === "cancelled" ? "appointment.cancel" : "appointment.update", subjectType: "appointment", subjectId: id, storeId: existing.store_id as string, oldJson: existing, newJson: updated, reason });
    return c.json({ ok: true, appointment: updated });
  });
}

function registerOrders(app: App): void {
  app.get("/api/orders", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "store_manager", "cashier", "accountant"]);
    if (user instanceof Response) return user;
    const scope = scopeForStore(user, requestedStoreId(c));
    if (scope instanceof Response) return scope;
    const storeScope = storeScopeSql(scope, "o.store_id");
    const rows = await all<Row>(
      c,
      `SELECT o.*, c.display_name AS customer_name
       FROM orders o LEFT JOIN customers c ON c.id = o.customer_id
       WHERE 1 = 1${storeScope.sql}
       ORDER BY o.business_date DESC, o.opened_at DESC LIMIT 500`,
      ...storeScope.values
    );
    return c.json({ ok: true, orders: rows });
  });

  app.post("/api/orders", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "store_manager", "cashier"]);
    if (user instanceof Response) return user;
    const body = await readBody(c);
    const storeId = str(body, "store_id") ?? primaryStoreId(user.storeIds);
    if (!storeId || !storeAllowed(user, storeId)) return jsonError(c, 403, "SCOPE_MISMATCH");
    const store = await first<{ entity_id: string }>(c, "SELECT entity_id FROM stores WHERE id = ?", storeId);
    if (!store) return jsonError(c, 422, "STORE_NOT_FOUND");
    const id = newId("ord");
    const businessDate = strDefault(body, "business_date", new Date().toISOString().slice(0, 10));
    const orderNo = str(body, "order_no") ?? `SO-${businessDate.replaceAll("-", "")}-${id.slice(-8)}`;
    await insertRow(c, "orders", {
      id,
      order_no: orderNo,
      entity_id: store.entity_id,
      store_id: storeId,
      customer_id: str(body, "customer_id"),
      appointment_id: str(body, "appointment_id"),
      business_date: businessDate,
      opened_at: nowIso(),
      status: "open",
      created_by: user.id,
      created_at: nowIso(),
      updated_at: nowIso()
    });
    const gstRate = await currentGstRate(c);
    const items = arr(body, "items") as Record<string, unknown>[];
    for (let i = 0; i < items.length; i++) {
      const raw = items[i]!;
      const quantity = Number(raw.quantity ?? 1);
      const unit = Number(raw.unit_price_cents ?? 0);
      const discount = Number(raw.discount_cents ?? 0);
      const gross = quantity * unit;
      const net = Math.max(0, gross - discount);
      const gst = gstCents(net, String(raw.gst_mode ?? "inclusive"), gstRate);
      const itemId = newId("item");
      await insertRow(c, "order_items", {
        id: itemId,
        order_id: id,
        line_no: i + 1,
        item_type: String(raw.item_type ?? "service"),
        service_id: bindValue(raw.service_id),
        product_id: bindValue(raw.product_id),
        card_type_id: bindValue(raw.card_type_id),
        description_snapshot: String(raw.description_snapshot ?? raw.name ?? "Item"),
        staff_id: bindValue(raw.staff_id),
        quantity,
        unit_price_cents: unit,
        gross_cents: gross,
        discount_cents: discount,
        net_cents: net,
        gst_cents: gst,
        commission_eligible: raw.commission_eligible === false ? 0 : 1,
        status: "active",
        created_at: nowIso(),
        updated_at: nowIso()
      });
      await createCommissionForItem(
        c,
        { id, store_id: storeId, business_date: businessDate },
        {
          id: itemId,
          staff_id: typeof raw.staff_id === "string" ? raw.staff_id : null,
          net_cents: net,
          commission_eligible: raw.commission_eligible === false ? 0 : 1
        }
      );
    }
    const order = await recalcOrder(c, id);
    await audit(c, { action: "order.create", subjectType: "order", subjectId: id, storeId, entityId: store.entity_id, newJson: order });
    return c.json({ ok: true, order }, 201);
  });

  app.get("/api/orders/:id", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "store_manager", "cashier", "accountant", "staff"]);
    if (user instanceof Response) return user;
    const id = c.req.param("id");
    const order = await first<Row>(c, "SELECT * FROM orders WHERE id = ? OR order_no = ?", id, id);
    if (!order) return jsonError(c, 404, "NOT_FOUND");
    if (!storeAllowed(user, order.store_id as string)) return jsonError(c, 403, "SCOPE_MISMATCH");
    const orderId = order.id as string;
    return c.json({
      ok: true,
      order,
      items: await all<Row>(c, "SELECT * FROM order_items WHERE order_id = ? ORDER BY line_no", orderId),
      payments: await all<Row>(c, "SELECT * FROM payments WHERE order_id = ? ORDER BY paid_at", orderId),
      card_transactions: await all<Row>(c, "SELECT * FROM card_transactions WHERE order_id = ? ORDER BY created_at", orderId),
      commission_entries: await all<Row>(c, "SELECT * FROM commission_entries WHERE order_id = ? ORDER BY created_at", orderId),
      audit: await all<Row>(c, "SELECT * FROM audit_logs WHERE subject_type = 'order' AND subject_id = ? ORDER BY occurred_at DESC LIMIT 50", orderId)
    });
  });

  app.patch("/api/orders/:id", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "store_manager", "cashier"]);
    if (user instanceof Response) return user;
    const id = c.req.param("id");
    const order = await first<Row>(c, "SELECT * FROM orders WHERE id = ?", id);
    if (!order) return jsonError(c, 404, "NOT_FOUND");
    if (order.status !== "open") return jsonError(c, 409, "ORDER_NOT_OPEN");
    if (!storeAllowed(user, order.store_id as string)) return jsonError(c, 403, "SCOPE_MISMATCH");
    const body = await readBody(c);
    await patchRow(c, "orders", id, {
      customer_id: str(body, "customer_id") ?? undefined,
      order_discount_cents: body["order_discount_cents"] === undefined ? undefined : int(body, "order_discount_cents")
    });
    const updated = await recalcOrder(c, id);
    await audit(c, { action: "order.update", subjectType: "order", subjectId: id, storeId: order.store_id as string, oldJson: order, newJson: updated });
    return c.json({ ok: true, order: updated });
  });

  app.post("/api/orders/:id/payments", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "store_manager", "cashier"]);
    if (user instanceof Response) return user;
    const id = c.req.param("id");
    const order = await first<Row>(c, "SELECT * FROM orders WHERE id = ?", id);
    if (!order) return jsonError(c, 404, "NOT_FOUND");
    if (!storeAllowed(user, order.store_id as string)) return jsonError(c, 403, "SCOPE_MISMATCH");
    const body = await readBody(c);
    const amount = int(body, "amount_cents");
    if (amount <= 0) return jsonError(c, 422, "AMOUNT_REQUIRED");
    const paymentId = newId("pay");
    await insertRow(c, "payments", {
      id: paymentId,
      order_id: id,
      store_id: order.store_id,
      payment_method_id: str(body, "payment_method_id"),
      card_id: str(body, "card_id"),
      amount_cents: amount,
      reference_no: str(body, "reference_no"),
      paid_at: str(body, "paid_at") ?? nowIso(),
      status: "posted",
      created_by: user.id,
      created_at: nowIso(),
      updated_at: nowIso()
    });
    if (str(body, "card_id")) {
      await createCardTxn(c, str(body, "card_id")!, order.customer_id as string, order.store_id as string, id, paymentId, "spend", -amount, "order payment", user.id);
    }
    const updated = await recalcOrder(c, id);
    await audit(c, { action: "payment.create", subjectType: "payment", subjectId: paymentId, storeId: order.store_id as string, newJson: { amount_cents: amount } });
    return c.json({ ok: true, order: updated, payment: await first<Row>(c, "SELECT * FROM payments WHERE id = ?", paymentId) });
  });

  app.post("/api/orders/:id/close", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "store_manager", "cashier"]);
    if (user instanceof Response) return user;
    const id = c.req.param("id");
    const order = await recalcOrder(c, id);
    if (!order) return jsonError(c, 404, "NOT_FOUND");
    if (!storeAllowed(user, order.store_id as string)) return jsonError(c, 403, "SCOPE_MISMATCH");
    await patchRow(c, "orders", id, { status: Number(order.balance_due_cents) > 0 ? "unpaid" : "closed", closed_at: nowIso() });
    if (order.appointment_id) {
      await patchRow(c, "appointments", order.appointment_id as string, { status: "completed", completed_order_id: id });
    }
    await c.env.DB.prepare("UPDATE commission_entries SET status = 'approved', updated_at = ? WHERE order_id = ?")
      .bind(nowIso(), id)
      .run();
    const updated = await first<Row>(c, "SELECT * FROM orders WHERE id = ?", id);
    await audit(c, { action: "order.close", subjectType: "order", subjectId: id, storeId: order.store_id as string, oldJson: order, newJson: updated });
    return c.json({ ok: true, order: updated });
  });

  app.post("/api/orders/:id/refund", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "store_manager", "accountant"]);
    if (user instanceof Response) return user;
    const id = c.req.param("id");
    const body = await readBody(c);
    const reason = str(body, "reason");
    const amount = int(body, "amount_cents");
    if (!reason || amount <= 0) return jsonError(c, 422, "REASON_AND_AMOUNT_REQUIRED");
    const order = await first<Row>(c, "SELECT * FROM orders WHERE id = ?", id);
    if (!order) return jsonError(c, 404, "NOT_FOUND");
    if (!storeAllowed(user, order.store_id as string)) return jsonError(c, 403, "SCOPE_MISMATCH");
    const refundId = newId("ref");
    await insertRow(c, "refunds", {
      id: refundId,
      order_id: id,
      payment_id: str(body, "payment_id"),
      store_id: order.store_id,
      amount_cents: amount,
      reason,
      status: "refunded",
      requested_by: user.id,
      approved_by: user.id,
      approved_at: nowIso(),
      refunded_at: nowIso(),
      created_at: nowIso(),
      updated_at: nowIso()
    });
    await c.env.DB.prepare("UPDATE commission_entries SET status = 'voided', commission_cents = 0, updated_at = ? WHERE order_id = ?")
      .bind(nowIso(), id)
      .run();
    await audit(c, { action: "order.refund", subjectType: "refund", subjectId: refundId, storeId: order.store_id as string, reason, newJson: { amount_cents: amount } });
    return c.json({ ok: true, refund: await first<Row>(c, "SELECT * FROM refunds WHERE id = ?", refundId), order: await recalcOrder(c, id) });
  });

  app.post("/api/orders/:id/void", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "store_manager"]);
    if (user instanceof Response) return user;
    const id = c.req.param("id");
    const body = await readBody(c);
    const reason = str(body, "reason");
    if (!reason) return jsonError(c, 422, "REASON_REQUIRED");
    const order = await first<Row>(c, "SELECT * FROM orders WHERE id = ?", id);
    if (!order) return jsonError(c, 404, "NOT_FOUND");
    if (!storeAllowed(user, order.store_id as string)) return jsonError(c, 403, "SCOPE_MISMATCH");
    await patchRow(c, "orders", id, { status: "voided", voided_at: nowIso(), voided_by: user.id, void_reason: reason });
    await c.env.DB.prepare("UPDATE payments SET status = 'voided', voided_at = ?, voided_by = ?, void_reason = ?, updated_at = ? WHERE order_id = ?")
      .bind(nowIso(), user.id, reason, nowIso(), id)
      .run();
    await c.env.DB.prepare("UPDATE commission_entries SET status = 'voided', updated_at = ? WHERE order_id = ?")
      .bind(nowIso(), id)
      .run();
    await audit(c, { action: "order.void", subjectType: "order", subjectId: id, storeId: order.store_id as string, reason, oldJson: order });
    return c.json({ ok: true, order: await first<Row>(c, "SELECT * FROM orders WHERE id = ?", id) });
  });
}

async function createCardTxn(
  c: Ctx,
  cardId: string,
  customerId: string,
  storeId: string,
  orderId: string | null,
  paymentId: string | null,
  type: string,
  amount: number,
  reason: string,
  userId: string
): Promise<Row> {
  const card = await first<{ balance_cents: number; bonus_balance_cents: number }>(
    c,
    "SELECT balance_cents, bonus_balance_cents FROM member_cards WHERE id = ?",
    cardId
  );
  if (!card) throw new Error("CARD_NOT_FOUND");
  const nextBalance = Number(card.balance_cents) + amount;
  if (nextBalance < 0) throw new Error("CARD_BALANCE_NEGATIVE");
  await patchRow(c, "member_cards", cardId, {
    balance_cents: nextBalance,
    total_topup_cents: amount > 0 ? undefined : undefined,
    total_spend_cents: amount < 0 ? undefined : undefined
  });
  return insertRow(c, "card_transactions", {
    id: newId("cardtxn"),
    card_id: cardId,
    customer_id: customerId,
    store_id: storeId,
    order_id: orderId,
    payment_id: paymentId,
    txn_type: type,
    amount_cents: amount,
    bonus_amount_cents: 0,
    balance_after_cents: nextBalance,
    reason,
    created_by: userId,
    created_at: nowIso()
  });
}

function registerCustomers(app: App): void {
  app.get("/api/customers", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "store_manager", "cashier"]);
    if (user instanceof Response) return user;
    const q = `%${c.req.query("q") ?? ""}%`;
    const scope = scopeForStore(user, requestedStoreId(c));
    if (scope instanceof Response) return scope;
    const storeScope = storeScopeSql(scope, "c.home_store_id");
    const rows = await all<Row>(
      c,
      `SELECT c.*,
              COALESCE((SELECT SUM(balance_cents) FROM member_cards mc WHERE mc.customer_id = c.id), 0) AS card_balance_cents
       FROM customers c
       WHERE (c.display_name LIKE ? OR c.phone_e164 LIKE ?)${storeScope.sql}
       ORDER BY c.updated_at DESC LIMIT 300`,
      q,
      q,
      ...storeScope.values
    );
    return c.json({ ok: true, customers: rows });
  });

  app.post("/api/customers", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "store_manager", "cashier"]);
    if (user instanceof Response) return user;
    const body = await readBody(c);
    const homeStoreId = str(body, "home_store_id") ?? primaryStoreId(user.storeIds);
    if (!homeStoreId || !storeAllowed(user, homeStoreId)) return jsonError(c, 403, "SCOPE_MISMATCH");
    const id = newId("cust");
    const row = await insertRow(c, "customers", {
      id,
      display_name: strDefault(body, "display_name", "Walk-in customer"),
      phone_e164: str(body, "phone_e164"),
      email: str(body, "email"),
      birthday: str(body, "birthday"),
      preferred_language: str(body, "preferred_language"),
      home_store_id: homeStoreId,
      source: strDefault(body, "source", "manual"),
      marketing_consent: bool01(body, "marketing_consent"),
      notes: str(body, "notes"),
      created_at: nowIso(),
      updated_at: nowIso()
    });
    await audit(c, { action: "customer.create", subjectType: "customer", subjectId: id, storeId: row.home_store_id as string | null, newJson: row });
    return c.json({ ok: true, customer: row }, 201);
  });

  app.get("/api/customers/:id", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "store_manager", "cashier"]);
    if (user instanceof Response) return user;
    const id = c.req.param("id");
    const customer = await first<Row>(c, "SELECT * FROM customers WHERE id = ?", id);
    if (!customer) return jsonError(c, 404, "NOT_FOUND");
    if (!storeAllowed(user, customer.home_store_id as string | null)) return jsonError(c, 403, "SCOPE_MISMATCH");
    return c.json({
      ok: true,
      customer,
      notes: await all<Row>(c, "SELECT * FROM customer_notes WHERE customer_id = ? ORDER BY created_at DESC", id),
      appointments: await all<Row>(c, "SELECT * FROM appointments WHERE customer_id = ? ORDER BY start_at DESC LIMIT 100", id),
      orders: await all<Row>(c, "SELECT * FROM orders WHERE customer_id = ? ORDER BY business_date DESC LIMIT 100", id),
      cards: await all<Row>(c, "SELECT * FROM member_cards WHERE customer_id = ? ORDER BY opened_at DESC", id),
      card_transactions: await all<Row>(c, "SELECT * FROM card_transactions WHERE customer_id = ? ORDER BY created_at DESC LIMIT 100", id)
    });
  });

  app.patch("/api/customers/:id", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "store_manager", "cashier"]);
    if (user instanceof Response) return user;
    const id = c.req.param("id");
    const oldRow = await first<Row>(c, "SELECT * FROM customers WHERE id = ?", id);
    if (!oldRow) return jsonError(c, 404, "NOT_FOUND");
    if (!storeAllowed(user, oldRow.home_store_id as string | null)) return jsonError(c, 403, "SCOPE_MISMATCH");
    const body = await readBody(c);
    const nextHomeStoreId = str(body, "home_store_id");
    if (nextHomeStoreId && !storeAllowed(user, nextHomeStoreId)) return jsonError(c, 403, "SCOPE_MISMATCH");
    await patchRow(c, "customers", id, {
      display_name: str(body, "display_name") ?? undefined,
      phone_e164: str(body, "phone_e164") ?? undefined,
      email: str(body, "email") ?? undefined,
      birthday: str(body, "birthday") ?? undefined,
      preferred_language: str(body, "preferred_language") ?? undefined,
      home_store_id: nextHomeStoreId ?? undefined,
      marketing_consent: body["marketing_consent"] === undefined ? undefined : bool01(body, "marketing_consent"),
      notes: str(body, "notes") ?? undefined
    });
    const newRow = await first<Row>(c, "SELECT * FROM customers WHERE id = ?", id);
    await audit(c, { action: "customer.update_sensitive", subjectType: "customer", subjectId: id, storeId: oldRow.home_store_id as string | null, oldJson: oldRow, newJson: newRow });
    return c.json({ ok: true, customer: newRow });
  });

  app.post("/api/cards/:id/adjust", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "store_manager", "accountant"]);
    if (user instanceof Response) return user;
    const body = await readBody(c);
    const reason = str(body, "reason");
    if (!reason) return jsonError(c, 422, "REASON_REQUIRED");
    const cardId = c.req.param("id");
    const card = await first<{ customer_id: string; store_id: string }>(c, "SELECT customer_id, store_id FROM member_cards WHERE id = ?", cardId);
    if (!card) return jsonError(c, 404, "NOT_FOUND");
    if (!storeAllowed(user, card.store_id)) return jsonError(c, 403, "SCOPE_MISMATCH");
    try {
      const txn = await createCardTxn(c, cardId, card.customer_id, card.store_id, null, null, "adjustment", int(body, "amount_cents"), reason, user.id);
      await audit(c, { action: "card.adjust", subjectType: "member_card", subjectId: cardId, storeId: card.store_id, reason, newJson: txn });
      return c.json({ ok: true, transaction: txn, card: await first<Row>(c, "SELECT * FROM member_cards WHERE id = ?", cardId) });
    } catch (e) {
      return jsonError(c, 409, e instanceof Error ? e.message : "CARD_ADJUST_FAILED");
    }
  });
}

function staffScopeSql(scope: StoreScope): { sql: string; values: string[] } {
  if (scope.all) return { sql: "", values: [] };
  const placeholders = scope.ids.map(() => "?").join(", ");
  return {
    sql: ` AND (s.primary_store_id IN (${placeholders})
      OR EXISTS (
        SELECT 1 FROM staff_store_assignments ssa
        WHERE ssa.staff_id = s.id AND ssa.store_id IN (${placeholders})
          AND (ssa.effective_to IS NULL OR ssa.effective_to >= date('now'))
      ))`,
    values: [...scope.ids, ...scope.ids]
  };
}

async function staffAllowed(c: Ctx, user: SessionUser, staffId: string): Promise<boolean> {
  if (isGlobalStoreUser(user)) return true;
  if (user.storeIds.length === 0) return false;
  const placeholders = user.storeIds.map(() => "?").join(", ");
  const row = await first<{ id: string }>(
    c,
    `SELECT s.id
     FROM staff s
     WHERE s.id = ?
       AND (s.primary_store_id IN (${placeholders})
         OR EXISTS (
           SELECT 1 FROM staff_store_assignments ssa
           WHERE ssa.staff_id = s.id AND ssa.store_id IN (${placeholders})
             AND (ssa.effective_to IS NULL OR ssa.effective_to >= date('now'))
         ))
     LIMIT 1`,
    staffId,
    ...user.storeIds,
    ...user.storeIds
  );
  return !!row;
}

function registerStaffAttendance(app: App): void {
  app.get("/api/staff", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "store_manager", "payroll_admin", "accountant"]);
    if (user instanceof Response) return user;
    const scope = scopeForStore(user, requestedStoreId(c));
    if (scope instanceof Response) return scope;
    const staffScope = staffScopeSql(scope);
    const rows = await all<Row>(
      c,
      `SELECT s.*, wp.pass_type, wp.expires_at AS pass_expires_at, et.cpf_status
       FROM staff s
       LEFT JOIN staff_work_passes wp ON wp.staff_id = s.id AND wp.mom_status = 'active'
       LEFT JOIN staff_employment_terms et ON et.staff_id = s.id AND (et.effective_to IS NULL OR et.effective_to >= date('now'))
       WHERE 1 = 1${staffScope.sql}
       ORDER BY s.status, s.preferred_name LIMIT 500`
      ,
      ...staffScope.values
    );
    return c.json({ ok: true, staff: rows });
  });

  app.post("/api/staff", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "payroll_admin"]);
    if (user instanceof Response) return user;
    const body = await readBody(c);
    const primaryStore = str(body, "primary_store_id") ?? primaryStoreId(user.storeIds);
    if (!primaryStore || !storeAllowed(user, primaryStore)) return jsonError(c, 403, "SCOPE_MISMATCH");
    const id = newId("staff");
    const row = await insertRow(c, "staff", {
      id,
      staff_no: str(body, "staff_no") ?? id,
      preferred_name: strDefault(body, "preferred_name", "New staff"),
      legal_name: str(body, "legal_name"),
      nationality: strDefault(body, "nationality", "SG"),
      residency_status: strDefault(body, "residency_status", "citizen"),
      phone_e164: str(body, "phone_e164"),
      primary_store_id: primaryStore,
      status: "active",
      joined_at: str(body, "joined_at") ?? new Date().toISOString().slice(0, 10),
      created_at: nowIso(),
      updated_at: nowIso()
    });
    if (row.primary_store_id) {
      await insertRow(c, "staff_store_assignments", {
        id: newId("ssa"),
        staff_id: id,
        store_id: row.primary_store_id,
        is_primary: 1,
        effective_from: row.joined_at,
        created_at: nowIso(),
        updated_at: nowIso()
      });
    }
    await audit(c, { action: "staff.create", subjectType: "staff", subjectId: id, storeId: row.primary_store_id as string | null, newJson: row });
    return c.json({ ok: true, staff: row }, 201);
  });

  app.get("/api/staff/:id", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "store_manager", "payroll_admin", "accountant", "staff"]);
    if (user instanceof Response) return user;
    const id = c.req.param("id");
    if (!(await staffAllowed(c, user, id))) return jsonError(c, 403, "SCOPE_MISMATCH");
    return c.json({
      ok: true,
      staff: await first<Row>(c, "SELECT * FROM staff WHERE id = ?", id),
      employment_terms: await all<Row>(c, "SELECT * FROM staff_employment_terms WHERE staff_id = ? ORDER BY effective_from DESC", id),
      work_passes: await all<Row>(c, "SELECT * FROM staff_work_passes WHERE staff_id = ? ORDER BY issued_at DESC", id),
      store_assignments: await all<Row>(c, "SELECT * FROM staff_store_assignments WHERE staff_id = ? ORDER BY effective_from DESC", id),
      attendance: await all<Row>(c, "SELECT * FROM attendance_days WHERE staff_id = ? ORDER BY work_date DESC LIMIT 60", id),
      commission: await all<Row>(c, "SELECT * FROM commission_entries WHERE staff_id = ? ORDER BY business_date DESC LIMIT 100", id),
      payroll_history: await all<Row>(c, "SELECT * FROM payroll_items WHERE staff_id = ? ORDER BY created_at DESC LIMIT 24", id)
    });
  });

  app.patch("/api/staff/:id", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "payroll_admin", "store_manager"]);
    if (user instanceof Response) return user;
    const id = c.req.param("id");
    const oldRow = await first<Row>(c, "SELECT * FROM staff WHERE id = ?", id);
    if (!oldRow) return jsonError(c, 404, "NOT_FOUND");
    if (!(await staffAllowed(c, user, id))) return jsonError(c, 403, "SCOPE_MISMATCH");
    const body = await readBody(c);
    await patchRow(c, "staff", id, {
      preferred_name: str(body, "preferred_name") ?? undefined,
      phone_e164: str(body, "phone_e164") ?? undefined,
      email: str(body, "email") ?? undefined,
      status: str(body, "status") ?? undefined,
      notes: str(body, "notes") ?? undefined
    });
    const newRow = await first<Row>(c, "SELECT * FROM staff WHERE id = ?", id);
    await audit(c, { action: "staff.update_sensitive", subjectType: "staff", subjectId: id, oldJson: oldRow, newJson: newRow });
    return c.json({ ok: true, staff: newRow });
  });

  app.post("/api/staff/:id/terms", async (c) => {
    const user = await guard(c, ["owner", "payroll_admin"]);
    if (user instanceof Response) return user;
    if (!(await staffAllowed(c, user, c.req.param("id")))) return jsonError(c, 403, "SCOPE_MISMATCH");
    const body = await readBody(c);
    const id = newId("term");
    const row = await insertRow(c, "staff_employment_terms", {
      id,
      staff_id: c.req.param("id"),
      entity_id: str(body, "entity_id"),
      employment_type: strDefault(body, "employment_type", "full_time"),
      pay_type: strDefault(body, "pay_type", "monthly"),
      basic_salary_cents: int(body, "basic_salary_cents"),
      hourly_rate_cents: int(body, "hourly_rate_cents"),
      daily_rate_cents: int(body, "daily_rate_cents"),
      ot_multiplier_bps: int(body, "ot_multiplier_bps", 15000),
      standard_hours_per_week: int(body, "standard_hours_per_week", 44),
      cpf_status: strDefault(body, "cpf_status", "exempt"),
      pr_start_date: str(body, "pr_start_date"),
      sdl_exempt: bool01(body, "sdl_exempt"),
      effective_from: strDefault(body, "effective_from", new Date().toISOString().slice(0, 10)),
      created_at: nowIso(),
      updated_at: nowIso()
    });
    await audit(c, { action: "employment_terms.create", subjectType: "staff", subjectId: c.req.param("id"), newJson: row });
    return c.json({ ok: true, employment_term: row }, 201);
  });

  app.post("/api/staff/:id/work-passes", async (c) => {
    const user = await guard(c, ["owner", "payroll_admin"]);
    if (user instanceof Response) return user;
    if (!(await staffAllowed(c, user, c.req.param("id")))) return jsonError(c, 403, "SCOPE_MISMATCH");
    const body = await readBody(c);
    const id = newId("pass");
    const row = await insertRow(c, "staff_work_passes", {
      id,
      staff_id: c.req.param("id"),
      pass_type: strDefault(body, "pass_type", "none"),
      pass_no_last4: str(body, "pass_no_last4"),
      sector: str(body, "sector"),
      source_country_group: str(body, "source_country_group"),
      levy_type: strDefault(body, "levy_type", "none"),
      levy_skill_tier: strDefault(body, "levy_skill_tier", "none"),
      issued_at: str(body, "issued_at"),
      expires_at: str(body, "expires_at"),
      fixed_monthly_salary_cents: int(body, "fixed_monthly_salary_cents"),
      mom_status: strDefault(body, "mom_status", "active"),
      created_at: nowIso(),
      updated_at: nowIso()
    });
    await audit(c, { action: "work_pass.create", subjectType: "staff", subjectId: c.req.param("id"), newJson: row });
    return c.json({ ok: true, work_pass: row }, 201);
  });

  app.get("/api/attendance", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "store_manager", "payroll_admin", "staff"]);
    if (user instanceof Response) return user;
    const scope = scopeForStore(user, requestedStoreId(c));
    if (scope instanceof Response) return scope;
    const storeScope = storeScopeSql(scope, "store_id");
    const rows = await all<Row>(
      c,
      `SELECT * FROM attendance_days WHERE 1 = 1${storeScope.sql} ORDER BY work_date DESC LIMIT 500`,
      ...storeScope.values
    );
    return c.json({ ok: true, attendance_days: rows });
  });

  app.post("/api/mobile/clock", async (c) => {
    const user = await guard(c, ALL_ROLES);
    if (user instanceof Response) return user;
    const body = await readBody(c);
    const staffId = str(body, "staff_id") ?? (await first<{ staff_id: string }>(c, "SELECT staff_id FROM users WHERE id = ?", user.id))?.staff_id;
    const storeId = str(body, "store_id") ?? primaryStoreId(user.storeIds);
    const eventType = strDefault(body, "event_type", "clock_in");
    if (!staffId || !storeId || !storeAllowed(user, storeId)) return jsonError(c, 403, "SCOPE_MISMATCH");
    const eventAt = str(body, "event_at") ?? nowIso();
    const log = await insertRow(c, "attendance_logs", {
      id: newId("attlog"),
      staff_id: staffId,
      store_id: storeId,
      event_type: eventType,
      event_at: eventAt,
      source: "mobile",
      device_id: str(body, "device_id"),
      lat: bindValue(body["lat"]),
      lng: bindValue(body["lng"]),
      photo_key: str(body, "photo_key"),
      created_at: nowIso()
    });
    await rebuildAttendanceDay(c, staffId, storeId, eventAt.slice(0, 10));
    await audit(c, { action: "attendance.clock", subjectType: "staff", subjectId: staffId, storeId, newJson: log });
    return c.json({
      ok: true,
      attendance_log: log,
      attendance_day: await first<Row>(c, "SELECT * FROM attendance_days WHERE staff_id = ? AND work_date = ?", staffId, eventAt.slice(0, 10))
    });
  });

  app.post("/api/attendance/fix", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "store_manager", "payroll_admin"]);
    if (user instanceof Response) return user;
    const body = await readBody(c);
    const reason = str(body, "reason");
    if (!reason) return jsonError(c, 422, "REASON_REQUIRED");
    const staffId = str(body, "staff_id");
    const storeId = str(body, "store_id");
    const eventAt = str(body, "event_at") ?? nowIso();
    if (!staffId || !storeId) return jsonError(c, 422, "STAFF_STORE_REQUIRED");
    if (!storeAllowed(user, storeId) || !(await staffAllowed(c, user, staffId))) return jsonError(c, 403, "SCOPE_MISMATCH");
    await insertRow(c, "attendance_logs", {
      id: newId("attlog"),
      staff_id: staffId,
      store_id: storeId,
      event_type: strDefault(body, "event_type", "clock_in"),
      event_at: eventAt,
      source: "admin",
      created_at: nowIso()
    });
    await rebuildAttendanceDay(c, staffId, storeId, eventAt.slice(0, 10));
    await audit(c, { action: "attendance.fix", subjectType: "staff", subjectId: staffId, storeId, reason });
    return c.json({ ok: true, attendance_day: await first<Row>(c, "SELECT * FROM attendance_days WHERE staff_id = ? AND work_date = ?", staffId, eventAt.slice(0, 10)) });
  });

  app.post("/api/attendance/approve", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "store_manager", "payroll_admin"]);
    if (user instanceof Response) return user;
    const body = await readBody(c);
    const id = str(body, "attendance_day_id");
    if (!id) return jsonError(c, 422, "ATTENDANCE_DAY_REQUIRED");
    const day = await first<{ staff_id: string; store_id: string }>(
      c,
      "SELECT staff_id, store_id FROM attendance_days WHERE id = ?",
      id
    );
    if (!day) return jsonError(c, 404, "NOT_FOUND");
    if (!storeAllowed(user, day.store_id) || !(await staffAllowed(c, user, day.staff_id))) return jsonError(c, 403, "SCOPE_MISMATCH");
    await patchRow(c, "attendance_days", id, {
      ot_minutes: body["ot_minutes"] === undefined ? undefined : int(body, "ot_minutes"),
      unpaid_minutes: body["unpaid_minutes"] === undefined ? undefined : int(body, "unpaid_minutes"),
      status: "approved"
    });
    await audit(c, { action: "attendance.approve_ot", subjectType: "attendance_day", subjectId: id, reason: str(body, "reason") });
    return c.json({ ok: true, attendance_day: await first<Row>(c, "SELECT * FROM attendance_days WHERE id = ?", id) });
  });
}

async function rebuildAttendanceDay(c: Ctx, staffId: string, storeId: string, date: string): Promise<void> {
  const logs = await all<{ event_type: string; event_at: string }>(
    c,
    "SELECT event_type, event_at FROM attendance_logs WHERE staff_id = ? AND date(event_at) = date(?) AND voided_at IS NULL ORDER BY event_at ASC",
    staffId,
    date
  );
  const firstIn = logs.find((log) => log.event_type === "clock_in")?.event_at ?? null;
  const lastOut = [...logs].reverse().find((log) => log.event_type === "clock_out")?.event_at ?? null;
  const worked = firstIn && lastOut ? Math.max(0, Math.round((Date.parse(lastOut) - Date.parse(firstIn)) / 60000)) : 0;
  const existing = await first<{ id: string }>(c, "SELECT id FROM attendance_days WHERE staff_id = ? AND work_date = ?", staffId, date);
  const row = {
    staff_id: staffId,
    store_id: storeId,
    work_date: date,
    first_clock_in_at: firstIn,
    last_clock_out_at: lastOut,
    worked_minutes: worked,
    status: firstIn && lastOut ? "complete" : "incomplete",
    calc_json: jsonText({ rebuilt_at: nowIso(), logs: logs.length }),
    updated_at: nowIso()
  };
  if (existing) {
    await patchRow(c, "attendance_days", existing.id, row);
  } else {
    await insertRow(c, "attendance_days", {
      id: newId("attday"),
      scheduled_minutes: 0,
      break_minutes: 0,
      late_minutes: 0,
      early_leave_minutes: 0,
      ot_minutes: 0,
      unpaid_minutes: 0,
      created_at: nowIso(),
      ...row
    });
  }
}

function registerCommissionPayroll(app: App): void {
  app.get("/api/commission", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "payroll_admin", "staff"]);
    if (user instanceof Response) return user;
    const rows = await all<Row>(c, "SELECT * FROM commission_entries ORDER BY business_date DESC LIMIT 500");
    return c.json({ ok: true, commission_entries: rows });
  });

  app.post("/api/commission/recalculate", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "payroll_admin"]);
    if (user instanceof Response) return user;
    const body = await readBody(c);
    const from = strDefault(body, "period_start", "1900-01-01");
    const to = strDefault(body, "period_end", "2999-12-31");
    await c.env.DB.prepare(
      `UPDATE commission_entries
       SET commission_cents = CASE WHEN rate_bps > 0 THEN ROUND(base_amount_cents * rate_bps / 10000.0) ELSE fixed_amount_cents END,
           updated_at = ?
       WHERE business_date BETWEEN ? AND ? AND status = 'draft'`
    )
      .bind(nowIso(), from, to)
      .run();
    await audit(c, { action: "commission.recalculate", subjectType: "commission", subjectId: `${from}:${to}` });
    return c.json({ ok: true, commission_entries: await all<Row>(c, "SELECT * FROM commission_entries WHERE business_date BETWEEN ? AND ? ORDER BY business_date", from, to) });
  });

  app.post("/api/commission/approve", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "payroll_admin"]);
    if (user instanceof Response) return user;
    const body = await readBody(c);
    const ids = arr(body, "entry_ids").filter((id): id is string => typeof id === "string");
    for (const id of ids) await patchRow(c, "commission_entries", id, { status: "approved" });
    await audit(c, { action: "commission.approve", subjectType: "commission", subjectId: ids.join(",") });
    return c.json({ ok: true, approved: ids.length });
  });

  app.get("/api/payroll/runs", async (c) => {
    const user = await guard(c, ["owner", "payroll_admin", "accountant"]);
    if (user instanceof Response) return user;
    return c.json({ ok: true, payroll_runs: await listTable(c, "payroll_runs", "period_start DESC") });
  });

  app.post("/api/payroll/runs", async (c) => {
    const user = await guard(c, ["owner", "payroll_admin"]);
    if (user instanceof Response) return user;
    const body = await readBody(c);
    const entityId = str(body, "entity_id");
    const periodStart = str(body, "period_start");
    const periodEnd = str(body, "period_end");
    if (!entityId || !periodStart || !periodEnd) return jsonError(c, 422, "ENTITY_PERIOD_REQUIRED");
    const runId = newId("payrun");
    await insertRow(c, "payroll_runs", {
      id: runId,
      entity_id: entityId,
      store_id: str(body, "store_id"),
      period_start: periodStart,
      period_end: periodEnd,
      status: "draft",
      rule_version_ids_json: jsonText({}),
      prepared_by: user.id,
      created_at: nowIso(),
      updated_at: nowIso()
    });
    await buildPayrollItems(c, runId);
    await audit(c, { action: "payroll.create_run", subjectType: "payroll_run", subjectId: runId, entityId });
    return c.json({ ok: true, payroll_run: await first<Row>(c, "SELECT * FROM payroll_runs WHERE id = ?", runId) }, 201);
  });

  app.get("/api/payroll/runs/:id", async (c) => {
    const user = await guard(c, ["owner", "payroll_admin", "accountant", "staff"]);
    if (user instanceof Response) return user;
    const id = c.req.param("id");
    return c.json({
      ok: true,
      payroll_run: await first<Row>(c, "SELECT * FROM payroll_runs WHERE id = ?", id),
      payroll_items: await all<Row>(c, "SELECT * FROM payroll_items WHERE payroll_run_id = ? ORDER BY staff_id", id),
      adjustments: await all<Row>(c, "SELECT * FROM payroll_adjustments WHERE payroll_run_id = ?", id),
      cpf_calculations: await all<Row>(c, "SELECT * FROM cpf_calculations WHERE payroll_item_id IN (SELECT id FROM payroll_items WHERE payroll_run_id = ?)", id),
      sdl_calculations: await all<Row>(c, "SELECT * FROM sdl_calculations WHERE payroll_item_id IN (SELECT id FROM payroll_items WHERE payroll_run_id = ?)", id),
      levy_calculations: await all<Row>(c, "SELECT * FROM levy_calculations WHERE payroll_item_id IN (SELECT id FROM payroll_items WHERE payroll_run_id = ?)", id)
    });
  });

  app.post("/api/payroll/runs/:id/recalculate", async (c) => {
    const user = await guard(c, ["owner", "payroll_admin"]);
    if (user instanceof Response) return user;
    const id = c.req.param("id");
    await c.env.DB.prepare("DELETE FROM payroll_items WHERE payroll_run_id = ? AND status = 'draft'").bind(id).run();
    await buildPayrollItems(c, id);
    await audit(c, { action: "payroll.recalculate", subjectType: "payroll_run", subjectId: id });
    return c.json({ ok: true, payroll_run: await first<Row>(c, "SELECT * FROM payroll_runs WHERE id = ?", id) });
  });

  app.post("/api/payroll/runs/:id/adjustments", async (c) => {
    const user = await guard(c, ["owner", "payroll_admin"]);
    if (user instanceof Response) return user;
    const body = await readBody(c);
    const reason = str(body, "reason");
    if (!reason) return jsonError(c, 422, "REASON_REQUIRED");
    const row = await insertRow(c, "payroll_adjustments", {
      id: newId("payadj"),
      staff_id: str(body, "staff_id"),
      payroll_run_id: c.req.param("id"),
      adjustment_type: strDefault(body, "adjustment_type", "correction"),
      amount_cents: int(body, "amount_cents"),
      cpf_applicable: bool01(body, "cpf_applicable", true),
      sdl_applicable: bool01(body, "sdl_applicable", true),
      reason,
      status: "approved",
      requested_by: user.id,
      approved_by: user.id,
      approved_at: nowIso(),
      created_at: nowIso(),
      updated_at: nowIso()
    });
    await audit(c, { action: "payroll.adjust", subjectType: "payroll_run", subjectId: c.req.param("id"), reason, newJson: row });
    return c.json({ ok: true, adjustment: row }, 201);
  });

  for (const [path, status, action] of [
    ["/api/payroll/runs/:id/approve", "approved", "payroll.approve"],
    ["/api/payroll/runs/:id/lock", "locked", "payroll.lock"],
    ["/api/payroll/runs/:id/mark-paid", "paid", "payroll.mark_paid"]
  ] as const) {
    app.post(path, async (c) => {
      const user = await guard(c, status === "approved" || status === "locked" ? ["owner"] : ["owner", "payroll_admin"]);
      if (user instanceof Response) return user;
      const id = c.req.param("id");
      const patch: Record<string, unknown> = { status };
      if (status === "approved") {
        patch.approved_by = user.id;
        patch.approved_at = nowIso();
      }
      if (status === "locked") patch.locked_at = nowIso();
      if (status === "paid") patch.paid_at = nowIso();
      await patchRow(c, "payroll_runs", id, patch);
      if (status === "locked") {
        await c.env.DB.prepare("UPDATE payroll_items SET status = 'locked', updated_at = ? WHERE payroll_run_id = ?")
          .bind(nowIso(), id)
          .run();
      }
      if (status === "paid") {
        await c.env.DB.prepare("UPDATE payroll_items SET status = 'paid', updated_at = ? WHERE payroll_run_id = ?")
          .bind(nowIso(), id)
          .run();
      }
      await audit(c, { action, subjectType: "payroll_run", subjectId: id });
      return c.json({ ok: true, payroll_run: await first<Row>(c, "SELECT * FROM payroll_runs WHERE id = ?", id) });
    });
  }
}

async function buildPayrollItems(c: Ctx, runId: string): Promise<void> {
  const run = await first<{ entity_id: string; store_id: string | null; period_start: string; period_end: string }>(
    c,
    "SELECT entity_id, store_id, period_start, period_end FROM payroll_runs WHERE id = ?",
    runId
  );
  if (!run) return;
  const staffRows = await all<{ id: string; primary_store_id: string | null; date_of_birth: string | null }>(
    c,
    `SELECT s.id, s.primary_store_id, s.date_of_birth
     FROM staff s
     WHERE s.status = 'active' AND (? IS NULL OR s.primary_store_id = ?)`,
    run.store_id,
    run.store_id
  );
  let totals = {
    gross: 0,
    employeeCpf: 0,
    employerCpf: 0,
    sdl: 0,
    levy: 0,
    net: 0,
    company: 0,
    quotaCredit: 0,
    quotaConsumption: 0,
    actualStaff: 0
  };
  const staffCostRuleCache = new Map<string, StaffCostRule>();
  for (const staff of staffRows) {
    const term = await first<{
      basic_salary_cents: number;
      hourly_rate_cents: number;
      cpf_status: string;
      sdl_exempt: number;
      staff_cost_rule_id: string | null;
      quota_generated_units_bps: number | null;
      quota_consumed_units_bps: number | null;
    }>(
      c,
      `SELECT basic_salary_cents, hourly_rate_cents, cpf_status, sdl_exempt,
              staff_cost_rule_id, quota_generated_units_bps, quota_consumed_units_bps
       FROM staff_employment_terms
       WHERE staff_id = ? AND entity_id = ? AND effective_from <= ?
         AND (effective_to IS NULL OR effective_to >= ?)
       ORDER BY effective_from DESC LIMIT 1`,
      staff.id,
      run.entity_id,
      run.period_end,
      run.period_start
    );
    const commission = await first<{ total: number }>(
      c,
      `SELECT COALESCE(SUM(commission_cents), 0) AS total
       FROM commission_entries
       WHERE staff_id = ? AND business_date BETWEEN ? AND ? AND status IN ('draft', 'approved')`,
      staff.id,
      run.period_start,
      run.period_end
    );
    const basic = Number(term?.basic_salary_cents ?? 0);
    const comm = Number(commission?.total ?? 0);
    const gross = basic + comm;
    const cpf = calcCpf(gross, term?.cpf_status ?? "exempt", staff.date_of_birth);
    const sdl = term?.sdl_exempt ? 0 : calcSdl(gross);
    const levy = await calcLevy(c, staff.id, run.period_start, run.period_end);
    const net = Math.max(0, gross - cpf.employee);
    const company = gross + cpf.employer + sdl + levy;
    const staffCostRule = await resolveStaffCostRule(c, term?.staff_cost_rule_id ?? null, run.period_end, staffCostRuleCache);
    const actualCost = calcActualStaffCost({
      gross,
      company,
      cpfStatus: term?.cpf_status ?? "exempt",
      statutoryEmployerCpf: cpf.employer,
      quotaGeneratedUnitsBps: Number(term?.quota_generated_units_bps ?? 0),
      quotaConsumedUnitsBps: Number(term?.quota_consumed_units_bps ?? 0),
      rule: staffCostRule
    });
    const itemId = newId("payitem");
    await insertRow(c, "payroll_items", {
      id: itemId,
      payroll_run_id: runId,
      staff_id: staff.id,
      entity_id: run.entity_id,
      primary_store_id: staff.primary_store_id,
      basic_pay_cents: basic,
      hourly_pay_cents: 0,
      ot_pay_cents: 0,
      commission_cents: comm,
      allowance_cents: 0,
      bonus_cents: 0,
      deduction_cents: 0,
      gross_pay_cents: gross,
      employee_cpf_cents: cpf.employee,
      employer_cpf_cents: cpf.employer,
      sdl_cents: sdl,
      foreign_worker_levy_cents: levy,
      net_pay_cents: net,
      company_cost_cents: company,
      quota_generated_units_bps: actualCost.quotaGeneratedUnitsBps,
      quota_consumed_units_bps: actualCost.quotaConsumedUnitsBps,
      quota_credit_cents: actualCost.quotaCreditCents,
      quota_consumption_cost_cents: actualCost.quotaConsumptionCostCents,
      actual_staff_cost_cents: actualCost.actualStaffCostCents,
      attendance_summary_json: jsonText({}),
      commission_summary_json: jsonText({ commission_cents: comm }),
      statutory_calc_json: jsonText({ cpf, sdl, levy }),
      boss_cost_snapshot_json: jsonText(actualCost.snapshot),
      status: "draft",
      created_at: nowIso(),
      updated_at: nowIso()
    });
    await insertRow(c, "cpf_calculations", {
      id: newId("cpfcalc"),
      payroll_item_id: itemId,
      staff_id: staff.id,
      rule_version_id: "manual_current_cpf",
      cpf_status: term?.cpf_status ?? "exempt",
      age_band: cpf.ageBand,
      ordinary_wage_cents: gross,
      additional_wage_cents: 0,
      total_wage_cents: gross,
      total_cpf_cents: cpf.employee + cpf.employer,
      employee_cpf_cents: cpf.employee,
      employer_cpf_cents: cpf.employer,
      rounding_json: jsonText({ mode: "nearest_dollar_total_floor_employee" }),
      created_at: nowIso()
    });
    await insertRow(c, "sdl_calculations", {
      id: newId("sdlcalc"),
      payroll_item_id: itemId,
      staff_id: staff.id,
      rule_version_id: "manual_current_sdl",
      wage_cents: gross,
      raw_sdl_cents: sdl,
      payable_sdl_cents: sdl,
      created_at: nowIso()
    });
    totals = {
      gross: totals.gross + gross,
      employeeCpf: totals.employeeCpf + cpf.employee,
      employerCpf: totals.employerCpf + cpf.employer,
      sdl: totals.sdl + sdl,
      levy: totals.levy + levy,
      net: totals.net + net,
      company: totals.company + company,
      quotaCredit: totals.quotaCredit + actualCost.quotaCreditCents,
      quotaConsumption: totals.quotaConsumption + actualCost.quotaConsumptionCostCents,
      actualStaff: totals.actualStaff + actualCost.actualStaffCostCents
    };
  }
  await c.env.DB.prepare(
    `UPDATE payroll_runs
     SET gross_cents = ?, employee_cpf_cents = ?, employer_cpf_cents = ?,
         sdl_cents = ?, foreign_worker_levy_cents = ?, net_pay_cents = ?,
         company_cost_cents = ?, quota_credit_cents = ?,
         quota_consumption_cost_cents = ?, actual_staff_cost_cents = ?,
         updated_at = ?
     WHERE id = ?`
  )
    .bind(
      totals.gross,
      totals.employeeCpf,
      totals.employerCpf,
      totals.sdl,
      totals.levy,
      totals.net,
      totals.company,
      totals.quotaCredit,
      totals.quotaConsumption,
      totals.actualStaff,
      nowIso(),
      runId
    )
    .run();
}

type StaffCostRule = {
  quotaCreditUnitCents: number;
  localCostEmployerCpfBps: number;
  defaultLocalQuotaGeneratedUnitsBps: number;
  employerBenefitCents: number;
  insuranceCents: number;
  housingTransportCents: number;
  trainingCostCents: number;
  adminOverheadCents: number;
  source: string;
};

type ActualStaffCostResult = {
  actualStaffCostCents: number;
  quotaGeneratedUnitsBps: number;
  quotaConsumedUnitsBps: number;
  quotaCreditCents: number;
  quotaConsumptionCostCents: number;
  snapshot: Record<string, number | string>;
};

const DEFAULT_STAFF_COST_RULE: StaffCostRule = {
  quotaCreditUnitCents: 69200,
  localCostEmployerCpfBps: 1700,
  defaultLocalQuotaGeneratedUnitsBps: 10000,
  employerBenefitCents: 0,
  insuranceCents: 0,
  housingTransportCents: 0,
  trainingCostCents: 0,
  adminOverheadCents: 0,
  source: "default"
};

async function resolveStaffCostRule(
  c: Ctx,
  ruleId: string | null,
  effectiveAt: string,
  cache: Map<string, StaffCostRule>
): Promise<StaffCostRule> {
  const cacheKey = ruleId ? `id:${ruleId}` : `default:${effectiveAt}`;
  const cached = cache.get(cacheKey);
  if (cached) return cached;
  const row = ruleId
    ? await first<{ id: string; rules_json: string }>(
      c,
      "SELECT id, rules_json FROM payroll_rule_versions WHERE id = ? AND rule_type = 'staff_cost'",
      ruleId
    )
    : await first<{ id: string; rules_json: string }>(
      c,
      `SELECT id, rules_json FROM payroll_rule_versions
       WHERE rule_type = 'staff_cost' AND effective_from <= ?
         AND (effective_to IS NULL OR effective_to >= ?)
       ORDER BY effective_from DESC LIMIT 1`,
      effectiveAt,
      effectiveAt
    );
  const parsed = parseStaffCostRule(row?.rules_json ?? null, row?.id ?? null);
  cache.set(cacheKey, parsed);
  return parsed;
}

function parseStaffCostRule(rulesJson: string | null, source: string | null): StaffCostRule {
  if (!rulesJson) return DEFAULT_STAFF_COST_RULE;
  try {
    const data = JSON.parse(rulesJson) as Record<string, unknown>;
    return {
      quotaCreditUnitCents: jsonNumber(data, "quota_credit_unit_cents", DEFAULT_STAFF_COST_RULE.quotaCreditUnitCents),
      localCostEmployerCpfBps: jsonNumber(data, "local_cost_employer_cpf_bps", DEFAULT_STAFF_COST_RULE.localCostEmployerCpfBps),
      defaultLocalQuotaGeneratedUnitsBps: jsonNumber(data, "default_local_quota_generated_units_bps", DEFAULT_STAFF_COST_RULE.defaultLocalQuotaGeneratedUnitsBps),
      employerBenefitCents: jsonNumber(data, "employer_benefit_cents", DEFAULT_STAFF_COST_RULE.employerBenefitCents),
      insuranceCents: jsonNumber(data, "insurance_cents", DEFAULT_STAFF_COST_RULE.insuranceCents),
      housingTransportCents: jsonNumber(data, "housing_transport_cents", DEFAULT_STAFF_COST_RULE.housingTransportCents),
      trainingCostCents: jsonNumber(data, "training_cost_cents", DEFAULT_STAFF_COST_RULE.trainingCostCents),
      adminOverheadCents: jsonNumber(data, "admin_overhead_cents", DEFAULT_STAFF_COST_RULE.adminOverheadCents),
      source: source ?? "staff_cost"
    };
  } catch {
    return DEFAULT_STAFF_COST_RULE;
  }
}

function jsonNumber(data: Record<string, unknown>, key: string, fallback: number): number {
  const value = data[key];
  if (typeof value === "number" && Number.isFinite(value)) return Math.trunc(value);
  if (typeof value === "string" && Number.isFinite(Number(value))) return Math.trunc(Number(value));
  return fallback;
}

function calcActualStaffCost(input: {
  gross: number;
  company: number;
  cpfStatus: string;
  statutoryEmployerCpf: number;
  quotaGeneratedUnitsBps: number;
  quotaConsumedUnitsBps: number;
  rule: StaffCostRule;
}): ActualStaffCostResult {
  const isLocal = input.cpfStatus !== "exempt";
  const quotaGeneratedUnitsBps =
    input.quotaGeneratedUnitsBps > 0
      ? input.quotaGeneratedUnitsBps
      : isLocal
        ? input.rule.defaultLocalQuotaGeneratedUnitsBps
        : 0;
  const quotaConsumedUnitsBps = Math.max(0, input.quotaConsumedUnitsBps);
  const quotaCreditCents = Math.round((quotaGeneratedUnitsBps * input.rule.quotaCreditUnitCents) / 10000);
  const quotaConsumptionCostCents = Math.round((quotaConsumedUnitsBps * input.rule.quotaCreditUnitCents) / 10000);
  const planningEmployerCpf = isLocal ? percent(input.gross, input.rule.localCostEmployerCpfBps) : input.statutoryEmployerCpf;
  const employerCpfPlanningDeltaCents = Math.max(0, planningEmployerCpf - input.statutoryEmployerCpf);
  const fixedOwnerCostsCents =
    input.rule.employerBenefitCents +
    input.rule.insuranceCents +
    input.rule.housingTransportCents +
    input.rule.trainingCostCents +
    input.rule.adminOverheadCents;
  const actualStaffCostCents = Math.max(
    0,
    input.company +
      employerCpfPlanningDeltaCents +
      fixedOwnerCostsCents +
      quotaConsumptionCostCents -
      quotaCreditCents
  );
  return {
    actualStaffCostCents,
    quotaGeneratedUnitsBps,
    quotaConsumedUnitsBps,
    quotaCreditCents,
    quotaConsumptionCostCents,
    snapshot: {
      rule_source: input.rule.source,
      company_cost_cents: input.company,
      local_cost_employer_cpf_bps: input.rule.localCostEmployerCpfBps,
      statutory_employer_cpf_cents: input.statutoryEmployerCpf,
      planning_employer_cpf_cents: planningEmployerCpf,
      employer_cpf_planning_delta_cents: employerCpfPlanningDeltaCents,
      quota_credit_unit_cents: input.rule.quotaCreditUnitCents,
      quota_generated_units_bps: quotaGeneratedUnitsBps,
      quota_consumed_units_bps: quotaConsumedUnitsBps,
      quota_credit_cents: quotaCreditCents,
      quota_consumption_cost_cents: quotaConsumptionCostCents,
      fixed_owner_costs_cents: fixedOwnerCostsCents,
      actual_staff_cost_cents: actualStaffCostCents
    }
  };
}

function calcCpf(gross: number, cpfStatus: string, dob: string | null): { employee: number; employer: number; ageBand: string } {
  if (gross <= 0 || cpfStatus === "exempt") return { employee: 0, employer: 0, ageBand: "exempt" };
  const age = dob ? Math.floor((Date.now() - Date.parse(dob)) / (365.25 * 24 * 60 * 60 * 1000)) : 40;
  let employeeBps = 2000;
  let employerBps = 1700;
  let ageBand = "55_and_below";
  if (age > 70) {
    employeeBps = 500;
    employerBps = 750;
    ageBand = "above_70";
  } else if (age > 65) {
    employeeBps = 750;
    employerBps = 900;
    ageBand = "above_65_to_70";
  } else if (age > 60) {
    employeeBps = 1250;
    employerBps = 1250;
    ageBand = "above_60_to_65";
  } else if (age > 55) {
    employeeBps = 1800;
    employerBps = 1600;
    ageBand = "above_55_to_60";
  }
  if (cpfStatus === "spr_year_1") {
    employeeBps = Math.round(employeeBps / 4);
    employerBps = Math.round(employerBps / 4);
  }
  if (cpfStatus === "spr_year_2") {
    employeeBps = Math.round(employeeBps / 2);
    employerBps = Math.round(employerBps / 2);
  }
  return {
    employee: Math.floor(percent(gross, employeeBps) / 100) * 100,
    employer: Math.round(percent(gross, employerBps) / 100) * 100,
    ageBand
  };
}

function calcSdl(wage: number): number {
  if (wage <= 0) return 0;
  return Math.min(Math.max(percent(wage, 25), 200), 1125);
}

async function calcLevy(c: Ctx, staffId: string, start: string, end: string): Promise<number> {
  const pass = await first<{ pass_type: string; levy_skill_tier: string | null }>(
    c,
    `SELECT pass_type, levy_skill_tier FROM staff_work_passes
     WHERE staff_id = ? AND mom_status = 'active'
       AND (expires_at IS NULL OR expires_at >= ?)
     ORDER BY issued_at DESC LIMIT 1`,
    staffId,
    start
  );
  if (!pass) return 0;
  if (pass.pass_type === "sp") return 65000;
  if (pass.pass_type !== "wp") return 0;
  return pass.levy_skill_tier === "higher_skilled" ? 30000 : 45000;
}

function registerReportsSettings(app: App): void {
  app.get("/api/reports/daily", async (c) => reportRevenue(c, "daily"));
  app.get("/api/reports/revenue", async (c) => reportRevenue(c, "revenue"));
  app.get("/api/reports/payroll", async (c) => {
    const user = await guard(c, ["owner", "payroll_admin", "accountant"]);
    if (user instanceof Response) return user;
    const rows = await all<Row>(
      c,
      `SELECT pi.*, s.preferred_name
       FROM payroll_items pi JOIN staff s ON s.id = pi.staff_id
       ORDER BY pi.created_at DESC LIMIT 500`
    );
    return c.json({ ok: true, rows });
  });
  app.get("/api/audit", async (c) => {
    const user = await guard(c, ["owner", "accountant", "payroll_admin"]);
    if (user instanceof Response) return user;
    return c.json({ ok: true, audit_logs: await listTable(c, "audit_logs", "occurred_at DESC") });
  });

  app.get("/api/settings/stores", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "accountant"]);
    if (user instanceof Response) return user;
    return c.json({
      ok: true,
      entities: await all<Row>(c, "SELECT * FROM entities ORDER BY legal_name"),
      stores: await all<Row>(c, "SELECT * FROM stores ORDER BY display_name"),
      opening_hours: await all<Row>(c, "SELECT * FROM store_opening_hours ORDER BY store_id, weekday"),
      holidays: await all<Row>(c, "SELECT * FROM store_holidays ORDER BY holiday_date DESC")
    });
  });
  app.post("/api/settings/stores", async (c) => createOrUpdateSimple(c, "stores", "settings.change", "store", ["owner"]));
  app.patch("/api/settings/stores/:id", async (c) => createOrUpdateSimple(c, "stores", "settings.change", "store", ["owner"], c.req.param("id")));

  app.get("/api/users", async (c) => {
    const user = await guard(c, ["owner"]);
    if (user instanceof Response) return user;
    return c.json({ ok: true, users: await all<Row>(c, "SELECT id, login_name, display_name, phone_e164, email, status, last_login_at, staff_id, created_at, updated_at FROM users ORDER BY display_name") });
  });
  app.post("/api/users", async (c) => {
    const user = await guard(c, ["owner"]);
    if (user instanceof Response) return user;
    const body = await readBody(c);
    const id = newId("usr");
    const providedPassword = str(body, "password");
    if (providedPassword) {
      const policyError = passwordPolicyError(providedPassword, str(body, "login_name"));
      if (policyError) return jsonError(c, 422, policyError);
    }
    const password = providedPassword ?? randomTemporaryPassword();
    const row = await insertRow(c, "users", {
      id,
      login_name: str(body, "login_name"),
      display_name: strDefault(body, "display_name", str(body, "login_name") ?? "User"),
      phone_e164: str(body, "phone_e164"),
      email: str(body, "email"),
      password_hash: await hashPassword(password),
      password_changed_at: null,
      session_version: 0,
      status: "active",
      staff_id: str(body, "staff_id"),
      created_at: nowIso(),
      updated_at: nowIso()
    });
    for (const role of arr(body, "roles")) {
      if (typeof role === "string") {
        await insertRow(c, "user_roles", {
          id: newId("role"),
          user_id: id,
          role: normalizeRole(role),
          scope_type: "group",
          granted_by: user.id,
          created_at: nowIso(),
          updated_at: nowIso()
        });
      }
    }
    await audit(c, { action: "auth.role_changed", subjectType: "user", subjectId: id, newJson: row });
    return c.json({
      ok: true,
      user: await first<Row>(
        c,
        "SELECT id, login_name, display_name, phone_e164, email, status, staff_id, created_at, updated_at FROM users WHERE id = ?",
        id
      ),
      temporary_password: password,
      must_change_password: true
    }, 201);
  });
  app.patch("/api/users/:id", async (c) => {
    const user = await guard(c, ["owner"]);
    if (user instanceof Response) return user;
    const id = c.req.param("id");
    const oldRow = await first<Row>(c, "SELECT * FROM users WHERE id = ?", id);
    if (!oldRow) return jsonError(c, 404, "NOT_FOUND");
    const body = await readBody(c);
    const forbidden = ["password", "password_hash", "password_changed_at", "session_version", "failed_login_count", "locked_until"];
    if (forbidden.some((key) => Object.prototype.hasOwnProperty.call(body, key))) {
      return jsonError(c, 422, "PASSWORD_FIELDS_FORBIDDEN");
    }
    const nextStatus = str(body, "status");
    if (nextStatus && !["active", "locked", "disabled"].includes(nextStatus)) {
      return jsonError(c, 422, "INVALID_STATUS");
    }
    const patch: Record<string, unknown> = {
      login_name: str(body, "login_name") ?? undefined,
      display_name: str(body, "display_name") ?? undefined,
      phone_e164: str(body, "phone_e164") ?? undefined,
      email: str(body, "email") ?? undefined,
      status: nextStatus ?? undefined,
      staff_id: str(body, "staff_id") ?? undefined
    };
    if (nextStatus && nextStatus !== oldRow.status) {
      patch.session_version = Number(oldRow.session_version ?? 0) + 1;
    }
    await patchRow(c, "users", id, patch);
    const newRow = await first<Row>(
      c,
      "SELECT id, login_name, display_name, phone_e164, email, status, last_login_at, staff_id, created_at, updated_at FROM users WHERE id = ?",
      id
    );
    await audit(c, { action: "auth.user_updated", subjectType: "user", subjectId: id, oldJson: oldRow, newJson: newRow });
    return c.json({ ok: true, user: newRow });
  });
  app.post("/api/users/:id/reset-password", async (c) => {
    const user = await guard(c, ["owner"]);
    if (user instanceof Response) return user;
    const id = c.req.param("id");
    const existing = await first<{ id: string; session_version: number }>(
      c,
      "SELECT id, session_version FROM users WHERE id = ?",
      id
    );
    if (!existing) return jsonError(c, 404, "NOT_FOUND");
    const temporaryPassword = randomTemporaryPassword();
    await c.env.DB.prepare(
      `UPDATE users
       SET password_hash = ?, password_changed_at = NULL,
           failed_login_count = 0, locked_until = NULL,
           session_version = ?, updated_at = ?
       WHERE id = ?`
    )
      .bind(await hashPassword(temporaryPassword), Number(existing.session_version) + 1, nowIso(), id)
      .run();
    await audit(c, { action: "auth.password_reset", subjectType: "user", subjectId: id });
    return c.json({ ok: true, temporary_password: temporaryPassword, must_change_password: true });
  });

  app.get("/api/catalog", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "store_manager", "cashier"]);
    if (user instanceof Response) return user;
    return c.json({
      ok: true,
      service_categories: await all<Row>(c, "SELECT * FROM service_categories ORDER BY sort_order, name"),
      services: await all<Row>(c, "SELECT * FROM services ORDER BY name"),
      products: await all<Row>(c, "SELECT * FROM products ORDER BY name")
    });
  });
  app.post("/api/catalog/services", async (c) => createOrUpdateSimple(c, "services", "settings.change", "service", ["owner", "area_manager"]));
  app.post("/api/catalog/products", async (c) => createOrUpdateSimple(c, "products", "settings.change", "product", ["owner", "area_manager"]));
  app.get("/api/settings/commission-rules", async (c) => simpleList(c, "commission_rules", ["owner", "payroll_admin", "accountant"]));
  app.post("/api/settings/commission-rules", async (c) => createOrUpdateSimple(c, "commission_rules", "commission.rule_change", "commission_rule", ["owner", "payroll_admin"]));
  app.get("/api/settings/payroll-rules", async (c) => simpleList(c, "payroll_rule_versions", ["owner", "payroll_admin", "accountant"]));
  app.post("/api/settings/payroll-rules", async (c) => createOrUpdateSimple(c, "payroll_rule_versions", "settings.change", "payroll_rule_version", ["owner", "payroll_admin"]));
  app.get("/api/settings/payment-methods", async (c) => simpleList(c, "payment_methods", ["owner", "accountant"]));
  app.post("/api/settings/payment-methods", async (c) => createOrUpdateSimple(c, "payment_methods", "settings.change", "payment_method", ["owner", "accountant"]));

  for (const exportPath of [
    "/api/orders/export",
    "/api/staff/export",
    "/api/attendance/export",
    "/api/commission/export",
    "/api/payroll/runs/:id/export-bank",
    "/api/payroll/runs/:id/export-cpf-sdl",
    "/api/reports/daily/export",
    "/api/reports/revenue/export",
    "/api/reports/payroll/export",
    "/api/audit/export"
  ]) {
    app.get(exportPath, async (c) => {
      const user = await guard(c, ["owner", "area_manager", "store_manager", "payroll_admin", "accountant"]);
      if (user instanceof Response) return user;
      return c.json({ ok: true, export_url: null, message: "Export job contract is registered; file generation is next step." });
    });
  }
}

async function reportRevenue(c: Ctx, kind: "daily" | "revenue") {
  const user = await guard(c, ["owner", "area_manager", "store_manager", "accountant"]);
  if (user instanceof Response) return user;
  const scope = scopeForStore(user, requestedStoreId(c));
  if (scope instanceof Response) return scope;
  const storeScope = storeScopeSql(scope, "o.store_id");
  const rows = await all<Row>(
    c,
    `SELECT o.business_date, o.store_id,
            COUNT(*) AS orders_count,
            COALESCE(SUM(o.subtotal_cents), 0) AS gross_sales_cents,
            COALESCE(SUM(o.item_discount_cents + o.order_discount_cents), 0) AS discounts_cents,
            COALESCE(SUM(o.total_cents), 0) AS total_cents,
            COALESCE(SUM(o.gst_cents), 0) AS gst_cents,
            COALESCE(SUM(o.paid_cents), 0) AS paid_cents
     FROM orders o
     WHERE o.status != 'voided'${storeScope.sql}
     GROUP BY o.business_date, o.store_id
     ORDER BY o.business_date DESC LIMIT 500`,
    ...storeScope.values
  );
  return c.json({ ok: true, report: kind, rows });
}

async function simpleList(c: Ctx, table: string, roles: string[]) {
  const user = await guard(c, roles);
  if (user instanceof Response) return user;
  return c.json({ ok: true, rows: await listTable(c, table) });
}

async function createOrUpdateSimple(
  c: Ctx,
  table: string,
  action: string,
  subjectType: string,
  roles: string[],
  id?: string
) {
  const user = await guard(c, roles);
  if (user instanceof Response) return user;
  const body = await readBody(c);
  const rowId = id ?? str(body, "id") ?? newId(subjectType);
  const oldRow = id ? await first<Row>(c, `SELECT * FROM ${table} WHERE id = ?`, rowId) : null;
  const row: Record<string, unknown> = { id: rowId, created_at: nowIso(), updated_at: nowIso() };
  for (const [key, value] of Object.entries(body)) {
    if (key === "id") continue;
    row[key] = bindValue(value);
  }
  if (id) {
    delete row.id;
    delete row.created_at;
    await patchRow(c, table, rowId, row);
  } else {
    await insertRow(c, table, row);
  }
  const newRow = await first<Row>(c, `SELECT * FROM ${table} WHERE id = ?`, rowId);
  await audit(c, { action, subjectType, subjectId: rowId, oldJson: oldRow, newJson: newRow });
  return c.json({ ok: true, row: newRow }, id ? 200 : 201);
}

export function registerLeanRoutes(app: App): void {
  registerAuth(app);
  registerDashboard(app);
  registerAppointments(app);
  registerOrders(app);
  registerCustomers(app);
  registerStaffAttendance(app);
  registerCommissionPayroll(app);
  registerReportsSettings(app);
}
