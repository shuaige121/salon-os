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
    password_changed_at: string | null;
  }>(
    c,
    "SELECT id, login_name, display_name, status, session_version, password_changed_at FROM users WHERE id = ?",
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
    sessionVersion: Number(row.session_version),
    passwordChangedAt: row.password_changed_at
  } as SessionUser & { passwordChangedAt: string | null };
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
  if (!(user as { passwordChangedAt?: string | null }).passwordChangedAt) {
    const p = c.req.path;
    if (!(p.includes("/auth/change-password") || p.includes("/auth/logout") || p.includes("/auth/me"))) {
      return jsonError(c, 403, "PASSWORD_CHANGE_REQUIRED");
    }
  }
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
  // P0-1: Imported legacy orders carry their authoritative totals in the order
  // header but have NO order_items (the migration only landed order heads). A
  // SUM-from-items recalc would zero out total_cents and destroy historical
  // revenue. So: if the order is a legacy import (legacy_id NOT NULL) and has no
  // active order_items, return the existing row untouched — never recompute,
  // never UPDATE. This protects all recalcOrder callers (payments/close/refund/
  // void/checkout/create idempotent path).
  const head = await first<{ legacy_id: string | null }>(c, "SELECT legacy_id FROM orders WHERE id = ?", orderId);
  if (head && head.legacy_id != null) {
    const activeItems = await first<{ n: number }>(
      c,
      "SELECT COUNT(*) AS n FROM order_items WHERE order_id = ? AND status != 'voided'",
      orderId
    );
    if (Number(activeItems?.n ?? 0) === 0) {
      return first<Row>(c, "SELECT * FROM orders WHERE id = ?", orderId);
    }
  }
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
  const taxableRaw = active.reduce((sum, item) => sum + Number(item.net_cents), 0);
  const gstRaw = active.reduce((sum, item) => sum + Number(item.gst_cents), 0);
  // Prices are GST-inclusive by default in the lean salon model. `gst_cents`
  // is the tax component for reporting, not an amount added on top of POS
  // line totals. If a future item needs exclusive GST, add a line_total_cents
  // snapshot column rather than inferring it here.
  const orderRowD = await first<{ order_discount_cents: number }>(c, "SELECT order_discount_cents FROM orders WHERE id = ?", orderId);
  const orderDiscount = orderRowD ? Number(orderRowD.order_discount_cents) : 0;
  const total = Math.max(0, taxableRaw - orderDiscount);
  // Guard divide-by-zero. When the taxable base is 0 there is nothing to
  // pro-rate, so the ratio is 0 (no taxable amount, no GST) — never NaN, and we
  // never carry a stale gstRaw onto an empty base.
  const discRatio = taxableRaw > 0 ? total / taxableRaw : 0;
  const taxable = Math.round(taxableRaw * discRatio);
  const gst = Math.round(gstRaw * discRatio);
  const refundRows = await all<{ amount_cents: number }>(c, "SELECT amount_cents FROM refunds WHERE order_id = ? AND status = 'refunded'", orderId);
  const refunded = refundRows.reduce((sum, r) => sum + Number(r.amount_cents), 0);
  const paid = Math.max(0, payments.reduce((sum, payment) => sum + Number(payment.amount_cents), 0) - refunded);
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

  app.get("/api/reports/cpf", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "payroll_admin", "accountant"]);
    if (user instanceof Response) return user;
    const rows = await all<Row>(c, "SELECT pr.entity_id AS entityId, e.legal_name AS entityName, substr(pr.period_start,1,7) AS month, COUNT(DISTINCT pi.staff_id) AS headcount, COALESCE(SUM(pi.employee_cpf_cents),0) AS empCpf, COALESCE(SUM(pi.employer_cpf_cents),0) AS erCpf, COALESCE(SUM(pi.sdl_cents),0) AS sdl, COALESCE(SUM(pi.foreign_worker_levy_cents),0) AS fwl FROM payroll_runs pr JOIN entities e ON e.id = pr.entity_id LEFT JOIN payroll_items pi ON pi.payroll_run_id = pr.id GROUP BY pr.entity_id, month ORDER BY month DESC");
    return c.json(rows.map((r) => { const tot = Number(r.empCpf) + Number(r.erCpf); return { entityId: r.entityId, entityName: r.entityName, month: r.month, headcount: Number(r.headcount), employeeContributionCents: Number(r.empCpf), employerContributionCents: Number(r.erCpf), totalCpfCents: tot, sdlCents: Number(r.sdl), fwlCents: Number(r.fwl), totalPayableCents: tot + Number(r.sdl) + Number(r.fwl), status: "draft", submittedAt: null, receiptNo: null }; }));
  });

  app.get("/api/reports/ir8a", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "payroll_admin", "accountant"]);
    if (user instanceof Response) return user;
    const rows = await all<Row>(c, "SELECT pr.entity_id AS entityId, e.legal_name AS entityName, substr(pr.period_start,1,4) AS year, COUNT(DISTINCT pi.staff_id) AS headcount, COALESCE(SUM(pi.gross_pay_cents),0) AS totGross, COALESCE(SUM(pi.employee_cpf_cents + pi.employer_cpf_cents),0) AS totCpf FROM payroll_runs pr JOIN entities e ON e.id = pr.entity_id LEFT JOIN payroll_items pi ON pi.payroll_run_id = pr.id GROUP BY pr.entity_id, year ORDER BY year DESC");
    return c.json(rows.map((r) => ({ entityId: r.entityId, entityName: r.entityName, year: Number(r.year), headcount: Number(r.headcount), totalGrossCents: Number(r.totGross), totalCpfCents: Number(r.totCpf), aisStatus: "pending", submittedAt: null, receiptNo: null })));
  });


  // ---- 真实 GST F5 报表(替代前端 fixture):按 entity 聚合真实订单 ----
  app.get("/api/reports/gst", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "payroll_admin", "accountant"]);
    if (user instanceof Response) return user;
    const qCase = "CASE WHEN o.business_date BETWEEN '2025-04-01' AND '2025-06-30' THEN '2025-Q2' WHEN o.business_date BETWEEN '2025-07-01' AND '2025-09-30' THEN '2025-Q3' WHEN o.business_date BETWEEN '2025-10-01' AND '2025-12-31' THEN '2025-Q4' WHEN o.business_date BETWEEN '2026-01-01' AND '2026-03-31' THEN '2026-Q1' ELSE NULL END";
    const rows = await all<Row>(c, "SELECT e.id AS entityId, e.legal_name AS entityName, e.gst_registered AS reg, " + qCase + " AS quarter, COALESCE(SUM(o.taxable_amount_cents),0) AS gross, COALESCE(SUM(o.gst_cents),0) AS gst FROM entities e JOIN stores s ON s.entity_id = e.id JOIN orders o ON o.store_id = s.id AND o.status != 'voided' AND o.business_date BETWEEN '2025-04-01' AND '2026-03-31' GROUP BY e.id, e.legal_name, e.gst_registered, quarter HAVING quarter IS NOT NULL ORDER BY gross DESC");
    return c.json(rows.map((r) => ({ entityId: r.entityId, entityName: r.entityName, quarter: r.quarter, isRegistered: Number(r.reg) === 1, grossRevenueCents: Number(r.gross), gstOutputCents: Number(r.gst), gstInputCents: 0, netGstCents: Number(r.gst) })));
  });


  // ---- 客户门户:手机号+密码登录(首登认领密码), 看余额/预约 ----
  app.post("/api/customer/login", async (c) => {
    const body = await readBody(c);
    const phone = str(body, "phone");
    const password = str(body, "password");
    if (!phone || !password) return jsonError(c, 400, "BAD_INPUT");
    const cust = await first<Row>(c, "SELECT id, display_name, phone_e164, password_hash FROM customers WHERE phone_e164 = ? LIMIT 1", phone);
    if (!cust) return jsonError(c, 401, "NO_SUCH_CUSTOMER");
    let hash = (cust.password_hash as string | null) ?? null;
    if (!hash) {
      if (password.length < 6) return jsonError(c, 400, "PASSWORD_TOO_SHORT");
      hash = await hashPassword(password);
      await c.env.DB.prepare("UPDATE customers SET password_hash = ?, updated_at = ? WHERE id = ?").bind(hash, nowIso(), cust.id).run();
    } else {
      const ok = await verifyPassword(password, hash);
      if (!ok) return jsonError(c, 401, "BAD_CREDENTIALS");
    }
    const secret = c.env.JWT_SECRET;
    if (!secret) return jsonError(c, 500, "JWT_SECRET_MISSING");
    const iat = Math.floor(Date.now() / 1000);
    const token = await signJwt({ sub: cust.id, role: "customer", lean_role: "customer", name: cust.display_name, login_name: cust.phone_e164, storeId: null, storeIds: [], entityIds: [], sessionVersion: 0, iat, exp: iat + 60 * 60 * 24 * 30 }, secret);
    const domain = c.env.AUTH_COOKIE_DOMAIN ? "; Domain=" + c.env.AUTH_COOKIE_DOMAIN : "";
    c.header("set-cookie", "salon_customer_session=" + encodeURIComponent(token) + "; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=2592000" + domain);
    return c.json({ ok: true, customer: { id: cust.id, name: cust.display_name } });
  });

  app.get("/api/customer/me", async (c) => {
    const cookie = c.req.header("cookie") ?? "";
    const m = cookie.match(/salon_customer_session=([^;]+)/);
    if (!m) return jsonError(c, 401, "NO_SESSION");
    const secret = c.env.JWT_SECRET;
    const payload = secret ? await verifyJwt(decodeURIComponent(m[1]), secret) : null;
    if (!payload || payload.role !== "customer") return jsonError(c, 401, "BAD_SESSION");
    const id = payload.sub;
    const cust = await first<Row>(c, "SELECT id, display_name, phone_e164 FROM customers WHERE id = ?", id);
    if (!cust) return jsonError(c, 404, "NOT_FOUND");
    const bal = await first<{ b: number }>(c, "SELECT COALESCE(SUM(balance_cents),0) AS b FROM member_cards WHERE customer_id = ?", id);
    const appts = await all<Row>(c, "SELECT id, start_at, status FROM appointments WHERE customer_id = ? ORDER BY start_at DESC LIMIT 10", id);
    const orders = await all<Row>(c, "SELECT id, order_no, business_date, total_cents FROM orders WHERE customer_id = ? ORDER BY business_date DESC LIMIT 10", id);
    return c.json({ ok: true, customer: { id: cust.id, name: cust.display_name, phone: cust.phone_e164 }, card_balance_cents: bal ? bal.b : 0, appointments: appts, recent_orders: orders });
  });

  app.post("/api/customer/logout", async (c) => {
    const domain = c.env.AUTH_COOKIE_DOMAIN ? "; Domain=" + c.env.AUTH_COOKIE_DOMAIN : "";
    c.header("set-cookie", "salon_customer_session=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0" + domain);
    return c.json({ ok: true });
  });


  // ---- compat: 其余 web 调用但 lean 未实现的端点(源数据为空/无法聚合 → 返回空但合法 shape, 消除 404)----
  app.get("/api/coupons", async (c) => {
    const user = await guard(c, ALL_ROLES);
    if (user instanceof Response) return user;
    return c.json({ total: 0, items: [] });
  });
  app.get("/api/gifts", async (c) => {
    const user = await guard(c, ALL_ROLES);
    if (user instanceof Response) return user;
    return c.json({ total: 0, items: [] });
  });
  // P0-7: discount approval workflow (real persistence, replaces the empty
  // stub). List is store-scoped; create raises a pending request; approve/reject
  // is store_manager/owner only.
  app.get("/api/discount-approvals", async (c) => {
    const user = await guard(c, ALL_ROLES);
    if (user instanceof Response) return user;
    const limit = Math.min(Number(c.req.query("limit") ?? 100), 500);
    const statusQ = c.req.query("status");
    const statusFilter = statusQ && ["pending", "approved", "rejected"].includes(statusQ) ? statusQ : null;
    const scope = scopeForStore(user, requestedStoreId(c));
    if (scope instanceof Response) return scope;
    const storeScope = storeScopeSql(scope, "da.store_id");
    const statusClause = statusFilter ? " AND da.status = ?" : "";
    const rows = await all<Row>(
      c,
      `SELECT da.*, u.display_name AS requested_by_name
       FROM discount_approvals da
       LEFT JOIN users u ON u.id = da.requested_by
       WHERE 1 = 1${storeScope.sql}${statusClause}
       ORDER BY da.created_at DESC LIMIT ?`,
      ...storeScope.values,
      ...(statusFilter ? [statusFilter] : []),
      limit
    );
    return c.json({ ok: true, total: rows.length, items: rows });
  });
  app.post("/api/discount-approvals", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "store_manager", "cashier"]);
    if (user instanceof Response) return user;
    const body = await readBody(c);
    const reason = str(body, "reason");
    if (!reason) return jsonError(c, 422, "REASON_REQUIRED");
    const storeId = str(body, "store_id") ?? primaryStoreId(user.storeIds);
    if (!storeId || !storeAllowed(user, storeId)) return jsonError(c, 403, "SCOPE_MISMATCH");
    // Codex P0: 校验 store 存在(owner 传不存在 store 会 FK 崩)。
    const storeExists = await first<{ id: string }>(c, "SELECT id FROM stores WHERE id = ?", storeId);
    if (!storeExists) return jsonError(c, 422, "STORE_NOT_FOUND");
    const orderId = str(body, "order_id");
    if (orderId) {
      const ord = await first<{ store_id: string }>(c, "SELECT store_id FROM orders WHERE id = ?", orderId);
      if (!ord) return jsonError(c, 422, "ORDER_NOT_FOUND");
      // Codex P0: 折扣审批的 store 必须 = 该订单所属 store(防跨店审批 A 店订单)。
      if (ord.store_id !== storeId) return jsonError(c, 422, "STORE_ORDER_MISMATCH");
      if (!storeAllowed(user, ord.store_id)) return jsonError(c, 403, "SCOPE_MISMATCH");
    }
    const id = newId("discapp");
    const row = await insertRow(c, "discount_approvals", {
      id,
      order_id: orderId,
      store_id: storeId,
      requested_by: user.id,
      amount_cents: Math.max(0, int(body, "amount_cents")),
      percent_bps: Math.max(0, int(body, "percent_bps")),
      reason,
      status: "pending",
      created_at: nowIso(),
      updated_at: nowIso()
    });
    await audit(c, { action: "discount.request", subjectType: "discount_approval", subjectId: id, storeId, reason, newJson: row });
    return c.json({ ok: true, discount_approval: await first<Row>(c, "SELECT * FROM discount_approvals WHERE id = ?", id) }, 201);
  });
  for (const [path, decision, action] of [
    ["/api/discount-approvals/:id/approve", "approved", "discount.approve"],
    ["/api/discount-approvals/:id/reject", "rejected", "discount.reject"]
  ] as const) {
    app.post(path, async (c) => {
      const user = await guard(c, ["owner", "area_manager", "store_manager"]);
      if (user instanceof Response) return user;
      const id = c.req.param("id");
      const da = await first<{ id: string; store_id: string; status: string }>(c, "SELECT id, store_id, status FROM discount_approvals WHERE id = ?", id);
      if (!da) return jsonError(c, 404, "NOT_FOUND");
      if (!storeAllowed(user, da.store_id)) return jsonError(c, 403, "SCOPE_MISMATCH");
      if (da.status !== "pending") return jsonError(c, 409, "NOT_PENDING");
      const body = await readBody(c);
      await patchRow(c, "discount_approvals", id, {
        status: decision,
        approved_by: user.id,
        approved_at: nowIso(),
        decision_reason: str(body, "reason") ?? undefined
      });
      await audit(c, { action, subjectType: "discount_approval", subjectId: id, storeId: da.store_id, newJson: { status: decision } });
      return c.json({ ok: true, discount_approval: await first<Row>(c, "SELECT * FROM discount_approvals WHERE id = ?", id) });
    });
  }
  app.get("/api/reports/staff/performance", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "store_manager", "payroll_admin", "accountant"]);
    if (user instanceof Response) return user;
    return c.json({ from: c.req.query("from") ?? "", to: c.req.query("to") ?? "", store_id: c.req.query("storeId") ?? null, rows: [] });
  });
  app.get("/api/reports/staff/commission", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "store_manager", "payroll_admin", "accountant"]);
    if (user instanceof Response) return user;
    return c.json({ from: c.req.query("from") ?? "", to: c.req.query("to") ?? "", store_id: c.req.query("storeId") ?? null, rows: [] });
  });
  app.get("/api/reports/staff/attendance", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "store_manager", "payroll_admin", "accountant"]);
    if (user instanceof Response) return user;
    return c.json({ from: c.req.query("from") ?? "", to: c.req.query("to") ?? "", store_id: c.req.query("storeId") ?? null, rows: [] });
  });


  // ---- compat: web 调 /api/members & /api/employees(lean 实为 /customers & /staff)----
  app.get("/api/members", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "store_manager", "cashier"]);
    if (user instanceof Response) return user;
    const q = `%${c.req.query("q") ?? ""}%`;
    const page = Math.max(1, parseInt(c.req.query("page") ?? "1", 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(c.req.query("limit") ?? "20", 10) || 20));
    const offset = (page - 1) * limit;
    const scope = scopeForStore(user, requestedStoreId(c));
    if (scope instanceof Response) return scope;
    const storeScope = storeScopeSql(scope, "c.home_store_id");
    const totalRow = await first<{ n: number }>(
      c,
      `SELECT count(*) AS n FROM customers c WHERE (c.display_name LIKE ? OR c.phone_e164 LIKE ?)${storeScope.sql}`,
      q, q, ...storeScope.values
    );
    const rows = await all<Row>(
      c,
      `SELECT c.id, c.display_name, c.phone_e164, c.created_at,
              COALESCE((SELECT SUM(o.total_cents) FROM orders o WHERE o.customer_id = c.id), 0) AS spent
       FROM customers c
       WHERE (c.display_name LIKE ? OR c.phone_e164 LIKE ?)${storeScope.sql}
       ORDER BY c.updated_at DESC LIMIT ? OFFSET ?`,
      q, q, ...storeScope.values, limit, offset
    );
    const items = rows.map((r) => ({
      id: r.id as string,
      name: (r.display_name as string) ?? "",
      phone: (r.phone_e164 as string) ?? null,
      nric_masked: null,
      tier: null,
      join_date: r.created_at ? String(r.created_at).slice(0, 10) : null,
      last_visit_date: null,
      total_spent_cents: String((r as Record<string, unknown>).spent ?? 0)
    }));
    return c.json({ total: totalRow?.n ?? 0, page, limit, items });
  });

  app.get("/api/employees", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "store_manager", "payroll_admin", "accountant"]);
    if (user instanceof Response) return user;
    const q = `%${c.req.query("q") ?? ""}%`;
    const page = Math.max(1, parseInt(c.req.query("page") ?? "1", 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(c.req.query("limit") ?? "20", 10) || 20));
    const offset = (page - 1) * limit;
    const scope = scopeForStore(user, requestedStoreId(c));
    if (scope instanceof Response) return scope;
    const staffScope = staffScopeSql(scope);
    const totalRow = await first<{ n: number }>(
      c,
      `SELECT count(*) AS n FROM staff s WHERE (s.preferred_name LIKE ? OR s.phone_e164 LIKE ? OR s.staff_no LIKE ?)${staffScope.sql}`,
      q, q, q, ...staffScope.values
    );
    const rows = await all<Row>(
      c,
      `SELECT s.id, s.staff_no, s.preferred_name, s.phone_e164, s.primary_store_id, s.status
       FROM staff s
       WHERE (s.preferred_name LIKE ? OR s.phone_e164 LIKE ? OR s.staff_no LIKE ?)${staffScope.sql}
       ORDER BY s.status, s.preferred_name LIMIT ? OFFSET ?`,
      q, q, q, ...staffScope.values, limit, offset
    );
    const items = rows.map((r) => ({
      id: r.id as string,
      code: (r.staff_no as string) ?? null,
      name: (r.preferred_name as string) ?? "",
      phone: (r.phone_e164 as string) ?? null,
      store_id: (r.primary_store_id as string) ?? null,
      status: (r.status as string) ?? "active",
      needs_review: 0
    }));
    return c.json({ total: totalRow?.n ?? 0, page, limit, items });
  });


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
  // P2-2: register the static export route BEFORE /api/orders/:id so the `:id`
  // matcher does not swallow `export`.
  app.get("/api/orders/export", exportStub);
  app.get("/api/orders", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "store_manager", "cashier", "accountant"]);
    if (user instanceof Response) return user;
    const scope = scopeForStore(user, requestedStoreId(c));
    if (scope instanceof Response) return scope;
    const storeScope = storeScopeSql(scope, "o.store_id");
    const from = c.req.query("from"); const to = c.req.query("to");
    const sn = c.req.query("sn") ?? c.req.query("q");
    const page = Math.max(1, parseInt(c.req.query("page") ?? "1", 10) || 1);
    const limit = Math.min(200, Math.max(1, parseInt(c.req.query("limit") ?? "50", 10) || 50));
    const offset = (page - 1) * limit;
    const conds: string[] = []; const vals: unknown[] = [];
    if (from) { conds.push("o.business_date >= ?"); vals.push(from); }
    if (to) { conds.push("o.business_date <= ?"); vals.push(to); }
    if (sn) { conds.push("o.order_no LIKE ?"); vals.push("%" + sn + "%"); }
    const where = "WHERE 1 = 1" + storeScope.sql + (conds.length ? " AND " + conds.join(" AND ") : "");
    const totalRow = await first<{ n: number }>(c, "SELECT count(*) AS n FROM orders o " + where, ...storeScope.values, ...vals);
    const sel = "SELECT o.id, o.legacy_id, o.order_no AS order_number, o.business_date, o.opened_at AS transaction_at, o.customer_id, c.display_name AS customer_name, o.store_id, CASE WHEN o.status = 'refunded' THEN 'refund' ELSE 'consume' END AS kind, o.status, o.subtotal_cents AS gross_cents, (o.item_discount_cents + o.order_discount_cents) AS discount_cents, o.gst_cents, o.total_cents AS net_cents, CASE WHEN o.status = 'refunded' THEN 1 ELSE 0 END AS is_refund FROM orders o LEFT JOIN customers c ON c.id = o.customer_id ";
    const rows = await all<Row>(c, sel + where + " ORDER BY o.business_date DESC, o.opened_at DESC LIMIT ? OFFSET ?", ...storeScope.values, ...vals, limit, offset);
    return c.json({ ok: true, total: totalRow ? totalRow.n : 0, page, limit, items: rows, orders: rows });
  });

  app.post("/api/orders", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "store_manager", "cashier"]);
    if (user instanceof Response) return user;
    const body = await readBody(c);
    const storeId = str(body, "store_id") ?? primaryStoreId(user.storeIds);
    if (!storeId || !storeAllowed(user, storeId)) return jsonError(c, 403, "SCOPE_MISMATCH");
    const store = await first<{ entity_id: string; gst_registered: number }>(c, "SELECT s.entity_id AS entity_id, e.gst_registered AS gst_registered FROM stores s JOIN entities e ON e.id = s.entity_id WHERE s.id = ?", storeId);
    if (!store) return jsonError(c, 422, "STORE_NOT_FOUND");
    const idemKey = str(body, "idempotency_key");
    if (idemKey) {
      const dup = await first<{ id: string }>(c, "SELECT id FROM orders WHERE idempotency_key = ?", idemKey);
      if (dup) return c.json({ ok: true, order: await recalcOrder(c, dup.id as string), idempotent: true }, 200);
    }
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
      idempotency_key: idemKey,
      created_by: user.id,
      created_at: nowIso(),
      updated_at: nowIso()
    });
    const gstRate = Number(store.gst_registered) === 1 ? await currentGstRate(c) : 0;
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
    const cardIdPre = str(body, "card_id");
    if (cardIdPre) {
      const cardOk = await first<{ id: string }>(c, "SELECT id FROM member_cards WHERE id = ? AND customer_id = ? AND balance_cents >= ?", cardIdPre, order.customer_id, amount);
      if (!cardOk) return jsonError(c, 422, "CARD_INVALID_OR_INSUFFICIENT");
    }
    const paymentId = newId("pay");
    let pmId = str(body, "payment_method_id");
    if (!pmId) {
      const method = (str(body, "method") ?? "").toLowerCase();
      const mt = /visa|master|credit|信用/.test(method) ? "credit_card"
        : /debit/.test(method) ? "debit_card"
        : /member|卡金|储值|card_balance|cardbalance/.test(method) ? "member_card"
        : /paynow/.test(method) ? "paynow"
        : /nets/.test(method) ? "nets"
        : /voucher|代金/.test(method) ? "voucher"
        : "cash";
      const pm = (await first<{ id: string }>(c, "SELECT id FROM payment_methods WHERE method_type = ? AND is_active = 1 ORDER BY sort_order LIMIT 1", mt))
        ?? (await first<{ id: string }>(c, "SELECT id FROM payment_methods WHERE is_active = 1 ORDER BY sort_order LIMIT 1"));
      pmId = pm ? (pm.id as string) : null;
    }
    if (!pmId) return jsonError(c, 422, "NO_PAYMENT_METHOD");
    // Codex P0: 卡扣减先做条件 UPDATE + 校验 changes()===1, 再记 payment。防 TOCTOU——
    // 预校验 SELECT 与扣减之间余额可能被并发改, 之前把扣减放进 batch 又不查 changes,
    // 会出现"扣 0 行却照记 posted payment"。只有真正扣成功才继续。
    let balAfter = 0;
    if (cardIdPre) {
      const debit = await c.env.DB.prepare("UPDATE member_cards SET balance_cents = balance_cents - ?, total_spend_cents = total_spend_cents + ?, updated_at = ? WHERE id = ? AND customer_id = ? AND balance_cents >= ?").bind(amount, amount, nowIso(), cardIdPre, order.customer_id, amount).run();
      if (!debit.meta || debit.meta.changes !== 1) return jsonError(c, 422, "CARD_INVALID_OR_INSUFFICIENT");
      const cardRow = await first<{ balance_cents: number }>(c, "SELECT balance_cents FROM member_cards WHERE id = ?", cardIdPre);
      balAfter = cardRow ? Number(cardRow.balance_cents) : 0;
    }
    const payStmts: any[] = [];
    payStmts.push(c.env.DB.prepare("INSERT INTO payments (id, order_id, store_id, payment_method_id, card_id, amount_cents, reference_no, paid_at, status, created_by, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)").bind(paymentId, id, order.store_id, pmId, cardIdPre ?? null, amount, str(body, "reference_no") ?? null, str(body, "paid_at") ?? nowIso(), "posted", user.id, nowIso(), nowIso()));
    if (cardIdPre) {
      payStmts.push(c.env.DB.prepare("INSERT INTO card_transactions (id, card_id, customer_id, store_id, order_id, payment_id, txn_type, amount_cents, bonus_amount_cents, balance_after_cents, reason, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(newId("cardtxn"), cardIdPre, order.customer_id, order.store_id, id, paymentId, "spend", -amount, 0, balAfter, "order payment", user.id, nowIso()));
    }
    await c.env.DB.batch(payStmts);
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
    // Credit member cards BEFORE marking the order closed. D1 has no
    // cross-statement transaction here, so if card crediting throws we want the
    // order to stay open (the 500 is safe and re-runnable) rather than be left
    // closed with topups/sales never credited.
    await creditCardsForClosedOrder(c, order, user.id);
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
    const paidRow = await first<{ paid: number }>(c, "SELECT COALESCE(SUM(amount_cents),0) AS paid FROM payments WHERE order_id = ? AND status = 'posted'", id);
    const refundedRow = await first<{ r: number }>(c, "SELECT COALESCE(SUM(amount_cents),0) AS r FROM refunds WHERE order_id = ? AND status = 'refunded'", id);
    const paid = Number(paidRow ? paidRow.paid : 0);
    const refundable = paid - Number(refundedRow ? refundedRow.r : 0);
    if (amount > refundable) return jsonError(c, 422, "REFUND_EXCEEDS_PAID");
    const paymentIdRef = str(body, "payment_id");
    // P0-5: figure out how much of this refund must go BACK ONTO A MEMBER CARD
    // before we write the refund row. Refunds may only credit a card by the
    // portion that was actually paid with that card on THIS order, never the
    // cash/other portion. We compute the card-refund plan up front and cap it by
    // the card's remaining net spend on this order (spend − prior card refunds).
    type CardRefundPlan = { cardId: string; paymentId: string | null; amount: number };
    const cardPlan: CardRefundPlan[] = [];
    if (order.customer_id) {
      // Per-card spend on this order (positive cents), minus refunds already
      // credited back to that card for this order.
      const cardSpend = await all<{ card_id: string; spent: number; already_refunded: number }>(
        c,
        `SELECT p.card_id AS card_id,
                COALESCE(SUM(p.amount_cents), 0) AS spent,
                COALESCE((SELECT SUM(ct.amount_cents) FROM card_transactions ct
                          WHERE ct.order_id = ? AND ct.card_id = p.card_id AND ct.txn_type = 'refund'), 0) AS already_refunded
         FROM payments p
         WHERE p.order_id = ? AND p.status = 'posted' AND p.card_id IS NOT NULL
           ${paymentIdRef ? "AND p.id = ?" : ""}
         GROUP BY p.card_id`,
        ...(paymentIdRef ? [id, id, paymentIdRef] : [id, id])
      );
      let remaining = amount;
      for (const cs of cardSpend) {
        if (remaining <= 0) break;
        const cardRefundable = Math.max(0, Number(cs.spent) - Number(cs.already_refunded));
        const give = Math.min(remaining, cardRefundable);
        if (give > 0) {
          cardPlan.push({ cardId: cs.card_id, paymentId: paymentIdRef, amount: give });
          remaining -= give;
        }
      }
    }
    const refundId = newId("ref");
    // P2-4: atomic guard against concurrent over-refund. The INSERT only lands
    // when (already-refunded + this amount) <= paid. Two racing identical
    // refunds: only the one whose SELECT still sees enough headroom inserts a
    // row; we verify changes()===1 and 409 otherwise. No read-then-write gap.
    const now = nowIso();
    const ins = await c.env.DB.prepare(
      `INSERT INTO refunds
         (id, order_id, payment_id, store_id, amount_cents, reason, status,
          requested_by, approved_by, approved_at, refunded_at, created_at, updated_at)
       SELECT ?, ?, ?, ?, ?, ?, 'refunded', ?, ?, ?, ?, ?, ?
       WHERE (SELECT COALESCE(SUM(amount_cents), 0) FROM refunds
              WHERE order_id = ? AND status = 'refunded') + ?
             <= (SELECT COALESCE(SUM(amount_cents), 0) FROM payments
                 WHERE order_id = ? AND status = 'posted')`
    )
      .bind(
        refundId, id, paymentIdRef ?? null, order.store_id, amount, reason,
        user.id, user.id, now, now, now, now,
        id, amount, id
      )
      .run();
    if (!ins.meta || ins.meta.changes !== 1) return jsonError(c, 409, "REFUND_EXCEEDS_PAID");
    await c.env.DB.prepare("UPDATE commission_entries SET status = 'voided', commission_cents = 0, updated_at = ? WHERE order_id = ?")
      .bind(nowIso(), id)
      .run();
    for (const plan of cardPlan) {
      await createCardTxn(c, plan.cardId, order.customer_id as string, order.store_id as string, id, plan.paymentId, "refund", plan.amount, "order refund (card portion)", user.id);
    }
    if (amount >= refundable) { await patchRow(c, "orders", id, { status: "refunded" }); }
    await audit(c, { action: "order.refund", subjectType: "refund", subjectId: refundId, storeId: order.store_id as string, reason, newJson: { amount_cents: amount, card_refund_cents: cardPlan.reduce((a, p) => a + p.amount, 0) } });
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
    // Codex P0: 拒绝对已作废/已退款订单再 void(否则每次 void 都重复给卡退款)。
    if (order.status === "voided" || order.status === "refunded") return jsonError(c, 422, "ORDER_ALREADY_FINALIZED");
    await c.env.DB.batch([
      c.env.DB.prepare("UPDATE orders SET status = 'voided', voided_at = ?, voided_by = ?, void_reason = ?, updated_at = ? WHERE id = ?").bind(nowIso(), user.id, reason, nowIso(), id),
      c.env.DB.prepare("UPDATE payments SET status = 'voided', voided_at = ?, voided_by = ?, void_reason = ?, updated_at = ? WHERE order_id = ?").bind(nowIso(), user.id, reason, nowIso(), id),
      c.env.DB.prepare("UPDATE commission_entries SET status = 'voided', updated_at = ? WHERE order_id = ?").bind(nowIso(), id)
    ]);
    const voidCardPays = await all<{ card_id: string; amount_cents: number }>(c, "SELECT card_id, amount_cents FROM payments WHERE order_id = ? AND card_id IS NOT NULL", id);
    for (const cp of voidCardPays) {
      if (cp.card_id && order.customer_id) {
        await createCardTxn(c, cp.card_id, order.customer_id as string, order.store_id as string, id, null, "refund", Math.abs(Number(cp.amount_cents)), "order void refund", user.id);
      }
    }
    await audit(c, { action: "order.void", subjectType: "order", subjectId: id, storeId: order.store_id as string, reason, oldJson: order });
    return c.json({ ok: true, order: await first<Row>(c, "SELECT * FROM orders WHERE id = ?", id) });
  });
}

// ===========================================================================
// Payment integration (provider-agnostic scaffold)
// ---------------------------------------------------------------------------
// salon-os 这边的"在线收款"链路与具体 PSP 解耦:cashier 调 /checkout 建一笔
// pending payment_intent → 经 adapter 调 PSP 建收款 → 顾客付 → PSP 回调
// /api/webhooks/:provider → 验签 → 写真实 payments 行 + recalc + 自动结单。
// 换 PSP = 只写一个 PaymentProvider(建收款 + 验签),其余链路不动。
// ===========================================================================

interface PaymentProvider {
  // 在 PSP 侧建一笔收款;返回外部引用 + 顾客付款入口(收款二维码 / 跳转链接)
  createCheckout(args: {
    c: Ctx;
    orderId: string;
    amountCents: number;
    method: string;
    reference: string;
  }): Promise<{ externalRef: string; checkoutUrl?: string | null; qrData?: string | null; raw?: unknown }>;
  // 验证 PSP 回调;返回是否可信 + 外部引用 + 是否已付 + 金额
  verifyWebhook(args: {
    c: Ctx;
    headers: Record<string, string>;
    rawBody: string;
  }): Promise<{ valid: boolean; externalRef?: string | null; paid?: boolean; amountCents?: number; raw?: unknown }>;
}

async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

// --- mock provider:无外部依赖,沙箱跑通整条 checkout→webhook→结单 闭环 -------
const mockProvider: PaymentProvider = {
  async createCheckout({ reference, amountCents, method }) {
    // 不调真 PSP:返回一个占位收款码 + 一个本地"付款"提示链接。
    const externalRef = reference;
    const qrData = `MOCKQR|${method}|${amountCents}|${externalRef}`;
    const checkoutUrl = `mock://pay?ref=${encodeURIComponent(externalRef)}&amt=${amountCents}`;
    return { externalRef, qrData, checkoutUrl, raw: { sandbox: true, method, amountCents } };
  },
  async verifyWebhook({ c, headers, rawBody }) {
    // 沙箱鉴权。Codex P0: 生产环境禁止无密钥的 mock(否则任意 JSON 可伪造 paid webhook);
    // 仅 dev/sandbox(APP_ENV != production)允许无密钥。设了密钥则必须 x-mock-secret 匹配。
    const env = c.env as unknown as Record<string, string>;
    const secret = env.MOCK_WEBHOOK_SECRET;
    if (env.APP_ENV === "production" && !secret) return { valid: false };
    if (secret && headers["x-mock-secret"] !== secret) return { valid: false };
    let p: Record<string, unknown> = {};
    try {
      p = JSON.parse(rawBody || "{}");
    } catch {
      return { valid: false };
    }
    const externalRef = (p.external_ref ?? p.ref ?? null) as string | null;
    const paid = (p.status ?? "paid") === "paid";
    return {
      valid: true,
      externalRef,
      paid,
      amountCents: p.amount_cents != null ? Number(p.amount_cents) : undefined,
      raw: p,
    };
  },
};

// --- HitPay provider:真实实现,靠 env 激活(MAS 持牌,PayNow/卡/Atome 全支持) ---
const hitpayProvider: PaymentProvider = {
  async createCheckout({ c, orderId, amountCents, method, reference }) {
    const env = c.env as unknown as Record<string, string>;
    const apiKey = env.HITPAY_API_KEY;
    if (!apiKey) throw new Error("PROVIDER_NOT_CONFIGURED:HITPAY_API_KEY");
    const base = env.HITPAY_API_BASE || "https://api.hit-pay.com/v1";
    const appBase = env.APP_BASE_URL || "";
    const form = new URLSearchParams();
    form.set("amount", (amountCents / 100).toFixed(2));
    form.set("currency", "SGD");
    form.set("reference_number", reference);
    if (appBase) {
      form.set("redirect_url", `${appBase}/cashier?paid=${encodeURIComponent(reference)}`);
      form.set("webhook", `${appBase}/api/webhooks/hitpay`);
    }
    const pm = /paynow/.test(method)
      ? "paynow_online"
      : /atome|bnpl|paylater/.test(method)
        ? "atome"
        : /card|visa|master/.test(method)
          ? "card"
          : "";
    if (pm) form.append("payment_methods[]", pm);
    const resp = await fetch(`${base}/payment-requests`, {
      method: "POST",
      headers: {
        "X-BUSINESS-API-KEY": apiKey,
        "Content-Type": "application/x-www-form-urlencoded",
        "X-Requested-With": "XMLHttpRequest",
      },
      body: form.toString(),
    });
    const data = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
    if (!resp.ok || !data.id) throw new Error("HITPAY_CREATE_FAILED:" + JSON.stringify(data));
    const qr = (data.qr_code_data as Record<string, unknown> | undefined)?.qr_code as string | undefined;
    return { externalRef: String(data.id), checkoutUrl: (data.url as string) ?? null, qrData: qr ?? null, raw: data };
  },
  async verifyWebhook({ c, rawBody }) {
    const env = c.env as unknown as Record<string, string>;
    const salt = env.HITPAY_SALT;
    if (!salt) throw new Error("PROVIDER_NOT_CONFIGURED:HITPAY_SALT");
    // HitPay 回调为 form-urlencoded,含 hmac 字段;其余字段按 key 排序拼接后 HMAC-SHA256。
    const params = new URLSearchParams(rawBody);
    const obj: Record<string, string> = {};
    for (const [k, v] of params) obj[k] = v;
    const hmac = obj["hmac"];
    delete obj["hmac"];
    const sorted = Object.keys(obj).sort().map((k) => `${k}${obj[k]}`).join("");
    const calc = await hmacSha256Hex(salt, sorted);
    return {
      valid: !!hmac && calc === hmac,
      externalRef: obj["payment_request_id"] ?? null,
      paid: (obj["status"] ?? "") === "completed",
      amountCents: obj["amount"] ? Math.round(parseFloat(obj["amount"]) * 100) : undefined,
      raw: obj,
    };
  },
};

// --- Stripe provider:真实实现,靠 env 激活(卡 + PayNow via Checkout Session) ---
const stripeProvider: PaymentProvider = {
  async createCheckout({ c, orderId, amountCents, method, reference }) {
    const env = c.env as unknown as Record<string, string>;
    const sk = env.STRIPE_SECRET_KEY;
    if (!sk) throw new Error("PROVIDER_NOT_CONFIGURED:STRIPE_SECRET_KEY");
    const appBase = env.APP_BASE_URL || "";
    const form = new URLSearchParams();
    form.set("mode", "payment");
    form.set("client_reference_id", reference);
    form.set("success_url", `${appBase}/cashier?paid=${encodeURIComponent(reference)}`);
    form.set("cancel_url", `${appBase}/cashier?cancelled=${encodeURIComponent(reference)}`);
    form.set("payment_method_types[0]", /paynow/.test(method) ? "paynow" : "card");
    form.set("line_items[0][price_data][currency]", "sgd");
    form.set("line_items[0][price_data][product_data][name]", `Order ${orderId}`);
    form.set("line_items[0][price_data][unit_amount]", String(amountCents));
    form.set("line_items[0][quantity]", "1");
    const resp = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: { Authorization: `Bearer ${sk}`, "Content-Type": "application/x-www-form-urlencoded" },
      body: form.toString(),
    });
    const data = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
    if (!resp.ok || !data.id) throw new Error("STRIPE_CREATE_FAILED:" + JSON.stringify(data));
    return { externalRef: String(data.id), checkoutUrl: (data.url as string) ?? null, qrData: null, raw: data };
  },
  async verifyWebhook({ c, headers, rawBody }) {
    const env = c.env as unknown as Record<string, string>;
    const whsec = env.STRIPE_WEBHOOK_SECRET;
    if (!whsec) throw new Error("PROVIDER_NOT_CONFIGURED:STRIPE_WEBHOOK_SECRET");
    const sigHeader = headers["stripe-signature"] || "";
    const parts: Record<string, string> = {};
    for (const kv of sigHeader.split(",")) {
      const [k, v] = kv.split("=");
      if (k && v) parts[k.trim()] = v.trim();
    }
    const t = parts["t"];
    const v1 = parts["v1"];
    if (!t || !v1) return { valid: false };
    const calc = await hmacSha256Hex(whsec, `${t}.${rawBody}`);
    if (calc !== v1) return { valid: false };
    let evt: Record<string, unknown> = {};
    try {
      evt = JSON.parse(rawBody);
    } catch {
      return { valid: false };
    }
    const obj = ((evt.data as Record<string, unknown> | undefined)?.object ?? {}) as Record<string, unknown>;
    const paid =
      evt.type === "checkout.session.completed" &&
      (obj.payment_status === "paid" || obj.status === "complete");
    return {
      valid: true,
      externalRef: (obj.id as string) ?? null,
      paid,
      amountCents: obj.amount_total != null ? Number(obj.amount_total) : undefined,
      raw: evt,
    };
  },
};

const PAYMENT_PROVIDERS: Record<string, PaymentProvider> = {
  mock: mockProvider,
  hitpay: hitpayProvider,
  stripe: stripeProvider,
};

// method 文本 → payment_methods.id(方法不存在则回落到任意启用方法)
async function resolvePaymentMethodId(c: Ctx, method: string | null, explicit?: string | null): Promise<string | null> {
  if (explicit) return explicit;
  const m = (method ?? "").toLowerCase();
  const mt = /visa|master|credit|信用/.test(m)
    ? "credit_card"
    : /debit/.test(m)
      ? "debit_card"
      : /member|卡金|储值|card_balance|cardbalance/.test(m)
        ? "member_card"
        : /paynow/.test(m)
          ? "paynow"
          : /nets/.test(m)
            ? "nets"
            : /voucher|代金/.test(m)
              ? "voucher"
              : /atome|grab|bnpl|paylater/.test(m)
                ? "bnpl"
                : "cash";
  const pm =
    (await first<{ id: string }>(c, "SELECT id FROM payment_methods WHERE method_type = ? AND is_active = 1 ORDER BY sort_order LIMIT 1", mt)) ??
    (await first<{ id: string }>(c, "SELECT id FROM payment_methods WHERE is_active = 1 ORDER BY sort_order LIMIT 1"));
  return pm ? (pm.id as string) : null;
}

// 开卡/充值入账:/close 与 webhook 自动结单共用的唯一真相(Codex 验证过的逻辑)
async function creditCardsForClosedOrder(c: Ctx, order: Row, actorId: string): Promise<void> {
  if (!order.customer_id) return;
  const id = order.id as string;
  const cardItems = await all<Row>(
    c,
    "SELECT id, item_type, card_type_id, net_cents FROM order_items WHERE order_id = ? AND item_type IN ('card_topup','card_sale') AND status = 'active'",
    id
  );
  for (const ci of cardItems) {
    const amt = Number(ci.net_cents);
    if (amt <= 0) continue;
    const ctId = ci.card_type_id as string | null;
    let cardId: string | null = null;
    const existing = ctId
      ? await first<{ id: string }>(c, "SELECT id FROM member_cards WHERE customer_id = ? AND card_type_id = ? AND status = 'active' LIMIT 1", order.customer_id, ctId)
      : await first<{ id: string }>(c, "SELECT id FROM member_cards WHERE customer_id = ? AND status = 'active' LIMIT 1", order.customer_id);
    if (existing) cardId = existing.id as string;
    else if (ctId && ci.item_type === "card_sale") {
      cardId = newId("card");
      await insertRow(c, "member_cards", {
        id: cardId,
        customer_id: order.customer_id,
        card_type_id: ctId,
        card_no: "C" + cardId.slice(-10).toUpperCase(),
        store_id: order.store_id,
        entity_id: order.entity_id,
        status: "active",
        opened_at: order.business_date,
        balance_cents: 0,
        bonus_balance_cents: 0,
        total_topup_cents: 0,
        total_spend_cents: 0,
        created_at: nowIso(),
        updated_at: nowIso(),
      });
    }
    if (cardId) {
      await createCardTxn(c, cardId, order.customer_id as string, order.store_id as string, id, null, "topup", amt, "card sale/topup", actorId);
    }
  }
}

function registerPayments(app: App): void {
  // 收银发起在线收款:建 pending intent → adapter 调 PSP → 返回收款码/链接
  app.post("/api/orders/:id/checkout", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "store_manager", "cashier"]);
    if (user instanceof Response) return user;
    const id = c.req.param("id");
    const order = await first<Row>(c, "SELECT * FROM orders WHERE id = ?", id);
    if (!order) return jsonError(c, 404, "NOT_FOUND");
    if (!storeAllowed(user, order.store_id as string)) return jsonError(c, 403, "SCOPE_MISMATCH");
    const body = await readBody(c);
    let amount = int(body, "amount_cents");
    if (amount <= 0) {
      const recalced = await recalcOrder(c, id);
      amount = Number(recalced?.balance_due_cents ?? 0);
    }
    if (amount <= 0) return jsonError(c, 422, "AMOUNT_REQUIRED");
    const method = (str(body, "method") ?? "paynow").toLowerCase();
    const env = c.env as unknown as Record<string, string>;
    const providerName = (str(body, "provider") ?? env.PAYMENT_PROVIDER ?? "mock").toLowerCase();
    const provider = PAYMENT_PROVIDERS[providerName];
    if (!provider) return jsonError(c, 400, "UNKNOWN_PROVIDER", providerName);
    const intentId = newId("pi");
    const reference = "REF" + intentId.slice(-12).toUpperCase();
    await insertRow(c, "payment_intents", {
      id: intentId,
      order_id: id,
      store_id: order.store_id,
      provider: providerName,
      method,
      amount_cents: amount,
      external_ref: null,
      status: "pending",
      created_by: user.id,
      created_at: nowIso(),
      updated_at: nowIso(),
    });
    let res;
    try {
      res = await provider.createCheckout({ c, orderId: id, amountCents: amount, method, reference });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      await patchRow(c, "payment_intents", intentId, { status: "failed", raw_json: msg, updated_at: nowIso() });
      // 未配置 PSP 凭据 → 501,提示设置 env;其余 PSP 报错 → 502
      const code = msg.startsWith("PROVIDER_NOT_CONFIGURED") ? 501 : 502;
      return jsonError(c, code, code === 501 ? "PROVIDER_NOT_CONFIGURED" : "PROVIDER_ERROR", msg);
    }
    await patchRow(c, "payment_intents", intentId, {
      external_ref: res.externalRef,
      checkout_url: res.checkoutUrl ?? null,
      qr_data: res.qrData ?? null,
      raw_json: res.raw ? JSON.stringify(res.raw) : null,
      updated_at: nowIso(),
    });
    await audit(c, { action: "payment.checkout", subjectType: "payment_intent", subjectId: intentId, storeId: order.store_id as string, newJson: { provider: providerName, method, amount_cents: amount } });
    return c.json({
      ok: true,
      intent_id: intentId,
      provider: providerName,
      method,
      amount_cents: amount,
      external_ref: res.externalRef,
      checkout_url: res.checkoutUrl ?? null,
      qr_data: res.qrData ?? null,
    });
  });

  // 收银轮询某单的支付意图状态(pending → paid)
  app.get("/api/orders/:id/intents", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "store_manager", "cashier"]);
    if (user instanceof Response) return user;
    const id = c.req.param("id");
    const order = await first<{ store_id: string }>(c, "SELECT store_id FROM orders WHERE id = ?", id);
    if (!order) return jsonError(c, 404, "NOT_FOUND");
    if (!storeAllowed(user, order.store_id as string)) return jsonError(c, 403, "SCOPE_MISMATCH");
    const items = await all<Row>(
      c,
      "SELECT id, provider, method, amount_cents, external_ref, status, checkout_url, qr_data, created_at, updated_at FROM payment_intents WHERE order_id = ? ORDER BY created_at DESC",
      id
    );
    return c.json({ ok: true, items });
  });

  // PSP 回调入口(无登录态;靠 adapter 验签):验签 → 写 payments → recalc → 自动结单
  app.post("/api/webhooks/:provider", async (c) => {
    const providerName = c.req.param("provider");
    const provider = PAYMENT_PROVIDERS[providerName];
    if (!provider) return jsonError(c, 404, "UNKNOWN_PROVIDER", providerName);
    const rawBody = await c.req.text();
    const headers: Record<string, string> = {};
    c.req.raw.headers.forEach((v, k) => {
      headers[k.toLowerCase()] = v;
    });
    let verified;
    try {
      verified = await provider.verifyWebhook({ c, headers, rawBody });
    } catch (e) {
      return jsonError(c, 400, "WEBHOOK_VERIFY_ERROR", e instanceof Error ? e.message : String(e));
    }
    if (!verified.valid) return jsonError(c, 401, "INVALID_SIGNATURE");
    if (!verified.externalRef) return jsonError(c, 400, "NO_REFERENCE");
    const intent = await first<Row>(c, "SELECT * FROM payment_intents WHERE provider = ? AND external_ref = ?", providerName, verified.externalRef);
    if (!intent) return jsonError(c, 404, "INTENT_NOT_FOUND");
    if (intent.status === "paid") return c.json({ ok: true, already: true }); // 幂等
    if (!verified.paid) {
      await patchRow(c, "payment_intents", intent.id as string, { status: "failed", raw_json: rawBody, updated_at: nowIso() });
      return c.json({ ok: true, status: "failed" });
    }
    const order = await first<Row>(c, "SELECT * FROM orders WHERE id = ?", intent.order_id);
    if (!order) return jsonError(c, 404, "ORDER_NOT_FOUND");
    const amount = verified.amountCents ?? Number(intent.amount_cents);
    const pmId = await resolvePaymentMethodId(c, intent.method as string | null);
    if (!pmId) return jsonError(c, 422, "NO_PAYMENT_METHOD");
    // webhook 无登录态:用发起 checkout 的收银员作为这笔付款的 actor(满足 users FK)
    const actorId = (intent.created_by as string | null) ?? (order.created_by as string);
    const paymentId = newId("pay");
    // Codex P0 幂等: 先原子翻 intent pending→paid 并校验 changes()===1。只有真正翻成功的
    // 那一次请求才继续写 payment + 结单;并发重投因 WHERE status='pending' 只一条命中,
    // 其余 changes()===0 直接当 already 返回, 杜绝重复 posted payment。
    const flip = await c.env.DB.prepare("UPDATE payment_intents SET status = 'paid', raw_json = ?, updated_at = ? WHERE id = ? AND status = 'pending'").bind(rawBody, nowIso(), intent.id).run();
    if (!flip.meta || flip.meta.changes !== 1) return c.json({ ok: true, already: true });
    await c.env.DB.prepare("INSERT INTO payments (id, order_id, store_id, payment_method_id, card_id, amount_cents, reference_no, paid_at, status, created_by, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)").bind(paymentId, order.id, order.store_id, pmId, null, amount, verified.externalRef, nowIso(), "posted", actorId, nowIso(), nowIso()).run();
    const recalced = await recalcOrder(c, order.id as string);
    if (recalced && Number(recalced.balance_due_cents) <= 0) {
      await patchRow(c, "orders", order.id as string, { status: "closed", closed_at: nowIso() });
      await c.env.DB.prepare("UPDATE commission_entries SET status = 'approved', updated_at = ? WHERE order_id = ?").bind(nowIso(), order.id).run();
      if (recalced.appointment_id) await patchRow(c, "appointments", recalced.appointment_id as string, { status: "completed", completed_order_id: order.id });
      await creditCardsForClosedOrder(c, recalced, actorId);
    }
    await audit(c, { action: "payment.webhook", subjectType: "payment", subjectId: paymentId, storeId: order.store_id as string, newJson: { provider: providerName, amount_cents: amount, ref: verified.externalRef } });
    return c.json({ ok: true, order: await first<Row>(c, "SELECT * FROM orders WHERE id = ?", order.id) });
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
  userId: string,
  // P1-3: optional bonus value (positive) credited to bonus_balance_cents on
  // topup/adjustment. Ignored for spend (spend draws bonus first, see below).
  bonusAmount = 0
): Promise<Row> {
  const card = await first<{ balance_cents: number; bonus_balance_cents: number }>(
    c,
    "SELECT balance_cents, bonus_balance_cents FROM member_cards WHERE id = ?",
    cardId
  );
  if (!card) throw new Error("CARD_NOT_FOUND");
  let upd;
  if (amount < 0) {
    // P1-3: spend (negative amount) draws down BONUS first, then principal
    // balance. Split the spend across the two buckets; both CHECKs (>= 0) and
    // the customer-ownership guard are enforced atomically in the UPDATE so a
    // racing write can never push either bucket negative.
    const spend = -amount;
    const bonusAvail = Number(card.bonus_balance_cents ?? 0);
    const fromBonus = Math.min(spend, bonusAvail);
    const fromBalance = spend - fromBonus;
    upd = await c.env.DB.prepare(
      "UPDATE member_cards SET balance_cents = balance_cents - ?, bonus_balance_cents = bonus_balance_cents - ?, total_spend_cents = total_spend_cents + ?, updated_at = ? WHERE id = ? AND customer_id = ? AND balance_cents - ? >= 0 AND bonus_balance_cents - ? >= 0"
    ).bind(fromBalance, fromBonus, spend, nowIso(), cardId, customerId, fromBalance, fromBonus).run();
  } else {
    // topup / refund / adjustment (>= 0). Principal grows by `amount`; bonus
    // grows by `bonusAmount` (e.g. promotional gift on a topup). total_topup
    // tracks principal contributions only.
    const bonus = Math.max(0, bonusAmount);
    upd = await c.env.DB.prepare(
      "UPDATE member_cards SET balance_cents = balance_cents + ?, bonus_balance_cents = bonus_balance_cents + ?, total_topup_cents = total_topup_cents + ?, updated_at = ? WHERE id = ? AND customer_id = ? AND balance_cents + ? >= 0"
    ).bind(amount, bonus, amount, nowIso(), cardId, customerId, amount).run();
  }
  if (!upd.meta || upd.meta.changes !== 1) throw new Error("CARD_BALANCE_NEGATIVE_OR_OWNERSHIP");
  const afterRow = await first<{ balance_cents: number; bonus_balance_cents: number }>(c, "SELECT balance_cents, bonus_balance_cents FROM member_cards WHERE id = ?", cardId);
  const nextBalance = afterRow ? Number(afterRow.balance_cents) : 0;
  return insertRow(c, "card_transactions", {
    id: newId("cardtxn"),
    card_id: cardId,
    customer_id: customerId,
    store_id: storeId,
    order_id: orderId,
    payment_id: paymentId,
    txn_type: type,
    amount_cents: amount,
    bonus_amount_cents: amount < 0 ? 0 : Math.max(0, bonusAmount),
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
    // P1-4: card must belong to a real customer (ownership confirmed below via
    // createCardTxn's `customer_id = ?` guard, and balance read here).
    const card = await first<{ customer_id: string; store_id: string; balance_cents: number; bonus_balance_cents: number }>(
      c,
      "SELECT customer_id, store_id, balance_cents, bonus_balance_cents FROM member_cards WHERE id = ?",
      cardId
    );
    if (!card) return jsonError(c, 404, "NOT_FOUND");
    if (!storeAllowed(user, card.store_id)) return jsonError(c, 403, "SCOPE_MISMATCH");
    const amount = int(body, "amount_cents");
    const bonusAmount = Math.max(0, int(body, "bonus_value_cents"));
    // P1-4: a negative adjustment may never exceed the spendable balance
    // (principal + bonus). Reject with an explicit 422 instead of letting the
    // atomic UPDATE silently no-op into a 409.
    if (amount < 0) {
      const spendable = Number(card.balance_cents) + Number(card.bonus_balance_cents);
      if (-amount > spendable) return jsonError(c, 422, "ADJUST_EXCEEDS_BALANCE");
    }
    // P1-4: large positive credits require owner approval. Anyone scoped to the
    // store can do small corrections; only owner can inflate a card by a large
    // amount (guards against arbitrary balance creation).
    const totalPositive = Math.max(0, amount) + bonusAmount;
    if (totalPositive > CARD_ADJUST_OWNER_THRESHOLD_CENTS && !isGlobalStoreUser(user)) {
      return jsonError(c, 403, "OWNER_APPROVAL_REQUIRED");
    }
    try {
      const txn = await createCardTxn(c, cardId, card.customer_id, card.store_id, null, null, "adjustment", amount, reason, user.id, bonusAmount);
      await audit(c, { action: "card.adjust", subjectType: "member_card", subjectId: cardId, storeId: card.store_id, reason, newJson: txn });
      return c.json({ ok: true, transaction: txn, card: await first<Row>(c, "SELECT * FROM member_cards WHERE id = ?", cardId) });
    } catch (e) {
      return jsonError(c, 409, e instanceof Error ? e.message : "CARD_ADJUST_FAILED");
    }
  });
}

// P1-4: positive card adjustments above this threshold (S$2,000) require owner.
const CARD_ADJUST_OWNER_THRESHOLD_CENTS = 200000;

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
  // P2-1: register the static export route BEFORE /api/staff/:id so the `:id`
  // matcher does not swallow `export`.
  app.get("/api/staff/export", exportStub);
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
    if (user.role === "staff") {
      const ownStaffId = (await first<{ staff_id: string }>(c, "SELECT staff_id FROM users WHERE id = ?", user.id))?.staff_id;
      if (ownStaffId !== id) return jsonError(c, 403, "SELF_ONLY");
    }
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
    const ownStaff = (await first<{ staff_id: string }>(c, "SELECT staff_id FROM users WHERE id = ?", user.id))?.staff_id;
    const clockManager = ["owner", "area_manager", "store_manager", "payroll_admin"].includes(user.role);
    const staffId = clockManager ? (str(body, "staff_id") ?? ownStaff) : ownStaff;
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
    const user = await guard(c, ["owner", "area_manager", "payroll_admin"]);
    if (user instanceof Response) return user;
    const scope = scopeForStore(user, requestedStoreId(c));
    if (scope instanceof Response) return scope;
    const cs = storeScopeSql(scope, "store_id");
    const rows = await all<Row>(c, "SELECT * FROM commission_entries WHERE 1 = 1" + cs.sql + " ORDER BY business_date DESC LIMIT 500", ...cs.values);
    return c.json({ ok: true, commission_entries: rows });
  });

  app.post("/api/commission/recalculate", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "payroll_admin"]);
    if (user instanceof Response) return user;
    const body = await readBody(c);
    const from = strDefault(body, "period_start", "1900-01-01");
    const to = strDefault(body, "period_end", "2999-12-31");
    // Non-owner users may only recalc commission for their own stores. owner is
    // global (scope.all) and recalcs every store.
    const scope = scopeForStore(user, requestedStoreId(c));
    if (scope instanceof Response) return scope;
    const cs = storeScopeSql(scope, "store_id");
    await c.env.DB.prepare(
      `UPDATE commission_entries
       SET commission_cents = CASE WHEN rate_bps > 0 THEN ROUND(base_amount_cents * rate_bps / 10000.0) ELSE fixed_amount_cents END,
           updated_at = ?
       WHERE business_date BETWEEN ? AND ? AND status = 'draft'${cs.sql}`
    )
      .bind(nowIso(), from, to, ...cs.values)
      .run();
    await audit(c, { action: "commission.recalculate", subjectType: "commission", subjectId: `${from}:${to}` });
    return c.json({ ok: true, commission_entries: await all<Row>(c, "SELECT * FROM commission_entries WHERE business_date BETWEEN ? AND ?" + cs.sql + " ORDER BY business_date", from, to, ...cs.values) });
  });

  app.post("/api/commission/approve", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "payroll_admin"]);
    if (user instanceof Response) return user;
    const body = await readBody(c);
    const ids = arr(body, "entry_ids").filter((id): id is string => typeof id === "string");
    // Non-owner users may only approve commission entries in their own stores.
    // Reject the whole batch if any entry is out of scope (or missing).
    for (const id of ids) {
      const entry = await first<{ store_id: string }>(c, "SELECT store_id FROM commission_entries WHERE id = ?", id);
      if (!entry) return jsonError(c, 404, "NOT_FOUND");
      if (!storeAllowed(user, entry.store_id)) return jsonError(c, 403, "SCOPE_MISMATCH");
    }
    for (const id of ids) await patchRow(c, "commission_entries", id, { status: "approved" });
    await audit(c, { action: "commission.approve", subjectType: "commission", subjectId: ids.join(",") });
    return c.json({ ok: true, approved: ids.length });
  });

  // 算薪前数据完整性门禁:逐个 active 员工校验 payroll/CPF/levy 必备字段, 缺啥红牌列出。
  // 让"HR 必须及时更新人员变动"从靠自觉变成系统把关——数据不全就别跑薪(否则算出来是错的)。
  app.get("/api/payroll/readiness", async (c) => {
    const user = await guard(c, ["owner", "payroll_admin", "accountant", "area_manager"]);
    if (user instanceof Response) return user;
    const entityId = c.req.query("entity_id");
    if (!entityId) return jsonError(c, 422, "ENTITY_REQUIRED");
    if (!isGlobalStoreUser(user) && !user.entityIds.includes(entityId)) return jsonError(c, 403, "SCOPE_MISMATCH");
    const periodEnd = c.req.query("period_end") ?? new Date().toISOString().slice(0, 10);
    const periodStart = c.req.query("period_start") ?? periodEnd.slice(0, 8) + "01";
    const staff = await all<{ id: string; preferred_name: string; date_of_birth: string | null; residency_status: string; primary_store_id: string | null }>(
      c,
      `SELECT s.id, s.preferred_name, s.date_of_birth, s.residency_status, s.primary_store_id
       FROM staff s JOIN stores st ON st.id = s.primary_store_id
       WHERE st.entity_id = ? AND s.status = 'active'
       ORDER BY s.preferred_name`,
      entityId
    );
    const issues: Array<{ staff_id: string; name: string; residency: string; missing: string[] }> = [];
    for (const s of staff) {
      const missing: string[] = [];
      if (!s.primary_store_id) missing.push("primary_store_id");
      if (!s.date_of_birth) missing.push("date_of_birth(CPF 年龄段)");
      const term = await first<{ cpf_status: string | null }>(
        c,
        `SELECT cpf_status FROM staff_employment_terms
         WHERE staff_id = ? AND entity_id = ? AND effective_from <= ?
           AND (effective_to IS NULL OR effective_to >= ?)
         ORDER BY effective_from DESC LIMIT 1`,
        s.id, entityId, periodEnd, periodStart
      );
      if (!term) missing.push("employment_terms(底薪/CPF身份)");
      else if (!term.cpf_status) missing.push("cpf_status");
      if (s.residency_status === "foreigner") {
        const pass = await first<{ pass_type: string; levy_skill_tier: string | null }>(
          c,
          `SELECT pass_type, levy_skill_tier FROM staff_work_passes
           WHERE staff_id = ? AND mom_status = 'active' AND (expires_at IS NULL OR expires_at >= ?)
           ORDER BY issued_at DESC LIMIT 1`,
          s.id, periodStart
        );
        if (!pass) missing.push("active_work_pass(levy/quota)");
        else if (pass.pass_type === "wp" && !pass.levy_skill_tier) missing.push("levy_skill_tier(WP 分档)");
      }
      if (missing.length > 0) issues.push({ staff_id: s.id, name: s.preferred_name, residency: s.residency_status, missing });
    }
    return c.json({
      ok: true,
      entity_id: entityId,
      period: { start: periodStart, end: periodEnd },
      total_active: staff.length,
      ready: issues.length === 0,
      issue_count: issues.length,
      issues
    });
  });

  // 缴纳/申报辅助:把已算好的 CPF/levy/SDL 汇成 HR 缴款与对账所需摘要 + 截止日。
  // 系统不替你付钱(走 GIRO/CPF EZPay/MOM), 但消灭手工录入、提交前对账、不漏截止日。
  app.get("/api/payroll/runs/:id/statutory", async (c) => {
    const user = await guard(c, ["owner", "payroll_admin", "accountant"]);
    if (user instanceof Response) return user;
    const id = c.req.param("id");
    const run = await first<{ entity_id: string; period_start: string; period_end: string }>(c, "SELECT entity_id, period_start, period_end FROM payroll_runs WHERE id = ?", id);
    if (!run) return jsonError(c, 404, "NOT_FOUND");
    if (!isGlobalStoreUser(user) && !user.entityIds.includes(run.entity_id)) return jsonError(c, 403, "SCOPE_MISMATCH");
    const itemSub = "(SELECT id FROM payroll_items WHERE payroll_run_id = ?)";
    const cpfRows = await all<Row>(c, `SELECT s.preferred_name AS name, cc.ordinary_wage_cents, cc.additional_wage_cents, cc.total_wage_cents, cc.employee_cpf_cents, cc.employer_cpf_cents, cc.total_cpf_cents FROM cpf_calculations cc JOIN staff s ON s.id = cc.staff_id WHERE cc.payroll_item_id IN ${itemSub} AND cc.total_cpf_cents > 0 ORDER BY s.preferred_name`, id);
    const levyRows = await all<Row>(c, `SELECT s.preferred_name AS name, lc.pass_type, lc.tier, lc.monthly_levy_cents FROM levy_calculations lc JOIN staff s ON s.id = lc.staff_id WHERE lc.payroll_item_id IN ${itemSub} ORDER BY lc.tier, s.preferred_name`, id);
    const sdlTotalRow = await first<{ t: number }>(c, `SELECT COALESCE(SUM(payable_sdl_cents),0) AS t FROM sdl_calculations WHERE payroll_item_id IN ${itemSub}`, id);
    const sum = (rows: Row[], col: string) => rows.reduce((a, r) => a + Number(r[col] ?? 0), 0);
    const py = Number(run.period_end.slice(0, 4));
    const pm = Number(run.period_end.slice(5, 7));
    const nextMonth = pm === 12 ? `${py + 1}-01` : `${py}-${String(pm + 1).padStart(2, "0")}`;
    return c.json({
      ok: true,
      run: { id, entity_id: run.entity_id, period_start: run.period_start, period_end: run.period_end },
      cpf: {
        channel: "CPF EZPay / GIRO",
        deadline: `${nextMonth}-14`,
        employees: cpfRows,
        total_employee_cpf_cents: sum(cpfRows, "employee_cpf_cents"),
        total_employer_cpf_cents: sum(cpfRows, "employer_cpf_cents"),
        total_cpf_cents: sum(cpfRows, "total_cpf_cents")
      },
      levy: {
        channel: "MOM (GIRO 自动扣账)",
        deadline: `${nextMonth}-17`,
        workers: levyRows,
        total_levy_cents: sum(levyRows, "monthly_levy_cents")
      },
      sdl: { channel: "随 CPF 缴 (SSG)", deadline: `${nextMonth}-14`, total_sdl_cents: Number(sdlTotalRow?.t ?? 0) },
      ir8a: { channel: "IRAS Auto-Inclusion (AIS)", deadline: `${py + 1}-03-01`, note: "年度员工收入申报" }
    });
  });

  app.get("/api/payroll/runs", async (c) => {
    const user = await guard(c, ["owner", "payroll_admin", "accountant"]);
    if (user instanceof Response) return user;
    const limit = Math.min(Number(c.req.query("limit") ?? 100), 500);
    // P0-9: non-owner only sees runs in their entity scope; if the run is
    // store-pinned it must also be in the user's store scope (store_id IS NULL
    // is an entity-wide run). Empty entity scope → 403 SCOPE_REQUIRED.
    if (isGlobalStoreUser(user)) {
      return c.json({ ok: true, payroll_runs: await listTable(c, "payroll_runs", "period_start DESC") });
    }
    if (user.entityIds.length === 0) return jsonError(c, 403, "SCOPE_REQUIRED");
    const entityPlaceholders = user.entityIds.map(() => "?").join(", ");
    const storeClause = user.storeIds.length > 0
      ? `(store_id IS NULL OR store_id IN (${user.storeIds.map(() => "?").join(", ")}))`
      : "store_id IS NULL";
    const rows = await all<Row>(
      c,
      `SELECT * FROM payroll_runs
       WHERE entity_id IN (${entityPlaceholders}) AND ${storeClause}
       ORDER BY period_start DESC LIMIT ?`,
      ...user.entityIds,
      ...user.storeIds,
      limit
    );
    return c.json({ ok: true, payroll_runs: rows });
  });

  app.post("/api/payroll/runs", async (c) => {
    const user = await guard(c, ["owner", "payroll_admin"]);
    if (user instanceof Response) return user;
    const body = await readBody(c);
    const entityId = str(body, "entity_id");
    const periodStart = str(body, "period_start");
    const periodEnd = str(body, "period_end");
    if (!entityId || !periodStart || !periodEnd) return jsonError(c, 422, "ENTITY_PERIOD_REQUIRED");
    // Codex P0: 非 owner 创建 run 也必须在自己 entity/store 范围内, 否则可给任意法人建薪资。
    const newStoreId = str(body, "store_id");
    if (!isGlobalStoreUser(user)) {
      if (!user.entityIds.includes(entityId)) return jsonError(c, 403, "SCOPE_MISMATCH");
      if (newStoreId && !user.storeIds.includes(newStoreId)) return jsonError(c, 403, "SCOPE_MISMATCH");
    }
    const runId = newId("payrun");
    await insertRow(c, "payroll_runs", {
      id: runId,
      entity_id: entityId,
      store_id: newStoreId,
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
    const user = await guard(c, ["owner", "payroll_admin", "accountant"]);
    if (user instanceof Response) return user;
    const id = c.req.param("id");
    const run = await first<{ entity_id: string; store_id: string | null }>(c, "SELECT entity_id, store_id FROM payroll_runs WHERE id = ?", id);
    if (!run) return jsonError(c, 404, "NOT_FOUND");
    // Non-owner users may only read runs whose entity (and store, when scoped)
    // fall inside their assigned entity/store scope. owner is global.
    if (!isGlobalStoreUser(user)) {
      if (!user.entityIds.includes(run.entity_id)) return jsonError(c, 403, "SCOPE_MISMATCH");
      if (run.store_id && !user.storeIds.includes(run.store_id)) return jsonError(c, 403, "SCOPE_MISMATCH");
    }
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
    const scoped = await payrollRunScope(c, user, id);
    if (scoped instanceof Response) return scoped;
    // 重算前清旧 draft items 及其法定计算子行。cpf/sdl/levy 的 payroll_item_id FK
    // 无 ON DELETE CASCADE, 必须先删子行再删 payroll_items, 否则 FOREIGN KEY 崩。
    const childWhere = "WHERE payroll_item_id IN (SELECT id FROM payroll_items WHERE payroll_run_id = ? AND status = 'draft')";
    await c.env.DB.batch([
      c.env.DB.prepare("DELETE FROM cpf_calculations " + childWhere).bind(id),
      c.env.DB.prepare("DELETE FROM sdl_calculations " + childWhere).bind(id),
      c.env.DB.prepare("DELETE FROM levy_calculations " + childWhere).bind(id),
      c.env.DB.prepare("DELETE FROM payroll_items WHERE payroll_run_id = ? AND status = 'draft'").bind(id)
    ]);
    await buildPayrollItems(c, id);
    await audit(c, { action: "payroll.recalculate", subjectType: "payroll_run", subjectId: id });
    return c.json({ ok: true, payroll_run: await first<Row>(c, "SELECT * FROM payroll_runs WHERE id = ?", id) });
  });

  app.post("/api/payroll/runs/:id/adjustments", async (c) => {
    const user = await guard(c, ["owner", "payroll_admin"]);
    if (user instanceof Response) return user;
    const scopedAdj = await payrollRunScope(c, user, c.req.param("id"));
    if (scopedAdj instanceof Response) return scopedAdj;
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
      const scopedSt = await payrollRunScope(c, user, id);
      if (scopedSt instanceof Response) return scopedSt;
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

// payroll run 写端点的归属校验:非 owner 必须该 run 的 entity/store 在自己 scope 内。
// 返回 run 行, 或 403/404 的 Response(调用方 instanceof Response 即 return)。
async function payrollRunScope(c: Ctx, user: SessionUser, runId: string): Promise<Row | Response> {
  const run = await first<Row>(c, "SELECT * FROM payroll_runs WHERE id = ?", runId);
  if (!run) return jsonError(c, 404, "NOT_FOUND");
  if (!isGlobalStoreUser(user)) {
    if (!user.entityIds.includes(run.entity_id as string)) return jsonError(c, 403, "SCOPE_MISMATCH");
    if (run.store_id && !user.storeIds.includes(run.store_id as string)) return jsonError(c, 403, "SCOPE_MISMATCH");
  }
  return run;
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
  // 外劳 levy 按公司外劳占比边际分档,一次性算好整个 entity 的 tier 映射(见 computeEntityLevyTiers)。
  const levyConfig = await loadLevyConfig(c);
  const levyTiers = await computeEntityLevyTiers(c, run.entity_id, run.period_start, levyConfig);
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
    // Approved payroll adjustments for this staff in this run. amount_cents is
    // signed (deductions/corrections may be negative). They roll into gross/net,
    // and conditionally into the CPF additional-wage base and the SDL base
    // depending on the per-adjustment cpf_applicable / sdl_applicable flags.
    const adj = await first<{ total: number; cpf_base: number; sdl_base: number; allowance: number; bonus: number; deduction: number }>(
      c,
      `SELECT COALESCE(SUM(amount_cents), 0) AS total,
              COALESCE(SUM(CASE WHEN cpf_applicable = 1 THEN amount_cents ELSE 0 END), 0) AS cpf_base,
              COALESCE(SUM(CASE WHEN sdl_applicable = 1 THEN amount_cents ELSE 0 END), 0) AS sdl_base,
              COALESCE(SUM(CASE WHEN adjustment_type = 'allowance' THEN amount_cents ELSE 0 END), 0) AS allowance,
              COALESCE(SUM(CASE WHEN adjustment_type = 'bonus' THEN amount_cents ELSE 0 END), 0) AS bonus,
              COALESCE(SUM(CASE WHEN adjustment_type = 'deduction' THEN amount_cents ELSE 0 END), 0) AS deduction
       FROM payroll_adjustments
       WHERE staff_id = ? AND payroll_run_id = ? AND status = 'approved'`,
      staff.id,
      runId
    );
    const adjTotal = Number(adj?.total ?? 0);
    const adjCpfBase = Number(adj?.cpf_base ?? 0);
    const adjSdlBase = Number(adj?.sdl_base ?? 0);
    const allowanceCents = Number(adj?.allowance ?? 0);
    const bonusCents = Number(adj?.bonus ?? 0);
    const deductionCents = Number(adj?.deduction ?? 0);
    const basic = Number(term?.basic_salary_cents ?? 0);
    const comm = Number(commission?.total ?? 0);
    // gross 不取负(schema payroll_runs/items 有 gross_cents>=0 约束)。扣款超过应发的
    // 极端情形会 clamp 到 0;真正的"超额扣款结转下月"需 carry-forward 机制(尚未实现,
    // 见 docs/SG-PAYROLL-COMPLIANCE.md)。deduction_cents 仍如实记录, 故可审计出超扣。
    const gross = Math.max(0, basic + comm + adjTotal);
    const cpfStatus = term?.cpf_status ?? "exempt";
    // CPF: basic is ordinary wage (ceiling applies); commission + cpf-applicable
    // adjustments are additional wage (no monthly OW ceiling).
    // CPF 附加工资基数不取负(扣款不产生负 CPF;cpf_applicable 扣款只把基数降到 0 为止)
    const additionalWage = Math.max(0, comm + adjCpfBase);
    const cpfOw = calcCpf(basic, cpfStatus, staff.date_of_birth, true);
    // P0-4: Additional Wage (AW) attracts CPF only up to the Additional Wage
    // Ceiling = annual CPF wage ceiling (S$102,000) minus the year-to-date
    // Ordinary Wage already subject to CPF. Compute YTD OW for this staff from
    // prior payroll runs in the SAME calendar year (period_end year), excluding
    // the current run (recalc deletes & rebuilds this run's cpf rows). Then the
    // AW base for CPF = min(AW, max(0, 10,200,000 − ytdOw)).
    const periodYear = run.period_end.slice(0, 4);
    const ytdOwRow = await first<{ ow: number }>(
      c,
      `SELECT COALESCE(SUM(cc.ordinary_wage_cents), 0) AS ow
       FROM cpf_calculations cc
       JOIN payroll_items pit ON pit.id = cc.payroll_item_id
       JOIN payroll_runs pr ON pr.id = pit.payroll_run_id
       WHERE cc.staff_id = ?
         AND pr.id != ?
         AND pr.status != 'voided'
         AND pr.period_end < ?
         AND substr(pr.period_end, 1, 4) = ?`,
      staff.id,
      runId,
      run.period_start,
      periodYear
    );
    const ytdOw = Number(ytdOwRow?.ow ?? 0);
    // Add the current month's OW (capped at the monthly OW ceiling, matching
    // what calcCpf used) into the YTD before computing the remaining AW room.
    const currentOw = Math.min(basic, CPF_OW_CEILING_CENTS);
    const awCeilingRemaining = Math.max(0, CPF_ANNUAL_WAGE_CEILING_CENTS - ytdOw - currentOw);
    const cpfAwBase = Math.min(additionalWage, awCeilingRemaining);
    const cpfAw = calcCpf(cpfAwBase, cpfStatus, staff.date_of_birth, false);
    const cpf = { employee: cpfOw.employee + cpfAw.employee, employer: cpfOw.employer + cpfAw.employer, ageBand: cpfOw.ageBand };
    // SDL base is basic + commission + sdl-applicable adjustments.
    const sdlWage = Math.max(0, basic + comm + adjSdlBase);
    const sdl = term?.sdl_exempt ? 0 : calcSdl(sdlWage);
    const levyAssign = levyTiers.get(staff.id) ?? null;
    const levyResult: LevyResult = levyAssign
      ? { cents: levyAssign.cents, workPassId: levyAssign.workPassId, passType: levyAssign.passType, skillTier: levyAssign.skillTier }
      : { cents: 0, workPassId: null, passType: "none", skillTier: null };
    const levy = levyResult.cents;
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
      allowance_cents: allowanceCents,
      bonus_cents: bonusCents,
      deduction_cents: deductionCents,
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
      statutory_calc_json: jsonText({ cpf, sdl, levy, adjustments: { total: adjTotal, cpf_base: adjCpfBase, sdl_base: adjSdlBase } }),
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
      ordinary_wage_cents: Math.min(basic, CPF_OW_CEILING_CENTS),
      // Record the AW base that actually attracted CPF (after the annual AW
      // ceiling cap), not the raw additional wage. (P0-4)
      additional_wage_cents: cpfAwBase,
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
      wage_cents: sdlWage,
      raw_sdl_cents: sdl,
      payable_sdl_cents: sdl,
      created_at: nowIso()
    });
    // Persist the foreign-worker levy calc, mirroring cpf/sdl. Only emit a row
    // when the staff actually holds a work pass; local/PR staff have no levy
    // record. The simplified model treats the levy as a flat monthly amount
    // (no per-day proration here), so daily/days fields stay 0.
    if (levyResult.passType !== "none") {
      await insertRow(c, "levy_calculations", {
        id: newId("levycalc"),
        payroll_item_id: itemId,
        staff_id: staff.id,
        work_pass_id: levyResult.workPassId,
        rule_version_id: "manual_current_levy",
        pass_type: levyResult.passType,
        sector: levyConfig.sector,
        tier: levyAssign ? String(levyAssign.tier) : null,
        skill_tier: levyResult.skillTier,
        days_payable: 0,
        monthly_levy_cents: levy,
        daily_levy_cents: 0,
        payable_levy_cents: levy,
        quota_snapshot_json: levyAssign
          ? JSON.stringify({ total_workforce: levyAssign.totalWorkforce, foreign_count: levyAssign.foreignCount, tier: levyAssign.tier, drc_bps: levyConfig.drcBps })
          : null,
        created_at: nowIso()
      });
    }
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

// CPF 缴交(私企/非退休金, MOM/CPF 官方费率)。OW 月顶 S$8,000(2026-01-01 起,旧值 $7,400)。
// 费率为 [雇主bps, 雇员bps],按 5 个年龄段。PR 默认 Graduated/Graduated(Table 2/3);
// Full rate(Table 1/4/5)须雇主+雇员联名向 CPF Board 申请获批, 系统不擅自套用 → 仅支持
// citizen/PR≥3年(Table 1)、PR第1年 G/G(Table 2)、PR第2年 G/G(Table 3)。
// 注:低薪过渡档(月薪 $50–$750 部分缴)尚未实现, 见 docs/SG-PAYROLL-COMPLIANCE.md。
const CPF_OW_CEILING_CENTS = 800000;
// Annual CPF wage ceiling (S$102,000). Used to cap the Additional Wage that
// attracts CPF: AW ceiling = annual ceiling − YTD Ordinary Wage. (P0-4)
const CPF_ANNUAL_WAGE_CEILING_CENTS = 10200000;
// 列序: [≤55, >55–60, >60–65, >65–70, >70];每格 [employerBps, employeeBps]
const CPF_TABLE1: [number, number][] = [[1700, 2000], [1600, 1800], [1250, 1250], [900, 750], [750, 500]]; // 公民 / PR≥3年
const CPF_TABLE2: [number, number][] = [[400, 500], [400, 500], [350, 500], [350, 500], [350, 500]]; // PR 第1年 G/G
const CPF_TABLE3: [number, number][] = [[900, 1500], [600, 1250], [350, 750], [350, 500], [350, 500]]; // PR 第2年 G/G

function calcCpf(gross: number, cpfStatus: string, dob: string | null, applyCeiling = true): { employee: number; employer: number; ageBand: string } {
  if (gross <= 0 || cpfStatus === "exempt") return { employee: 0, employer: 0, ageBand: "exempt" };
  const ow = applyCeiling ? Math.min(gross, CPF_OW_CEILING_CENTS) : gross;
  const age = dob ? Math.floor((Date.now() - Date.parse(dob)) / (365.25 * 24 * 60 * 60 * 1000)) : 40;
  let band = 0;
  let ageBand = "55_and_below";
  if (age > 70) { band = 4; ageBand = "above_70"; }
  else if (age > 65) { band = 3; ageBand = "above_65_to_70"; }
  else if (age > 60) { band = 2; ageBand = "above_60_to_65"; }
  else if (age > 55) { band = 1; ageBand = "above_55_to_60"; }
  const table = cpfStatus === "spr_year_1" ? CPF_TABLE2 : cpfStatus === "spr_year_2" ? CPF_TABLE3 : CPF_TABLE1;
  const [employerBps, employeeBps] = table[band]!;
  // 官方取整: 总额四舍五入到整元;雇员份额向下取整到整元;雇主 = 总 − 雇员。
  const total = Math.round(percent(ow, employerBps + employeeBps) / 100) * 100;
  const employee = Math.floor(percent(ow, employeeBps) / 100) * 100;
  return { employee, employer: total - employee, ageBand };
}

function calcSdl(wage: number): number {
  if (wage <= 0) return 0;
  return Math.min(Math.max(percent(wage, 25), 200), 1125);
}

type LevyResult = {
  cents: number;
  workPassId: string | null;
  passType: string;
  skillTier: string | null;
};

// 外劳 levy 按"公司外劳占总员工比例"边际分档(SG 服务业 DRC 35%):外劳越多,
// 靠后那些占的 tier 越高、月 levy 越贵。费率表放 payroll_rule_versions
// (id=manual_current_levy)的 rules_json, 可随 MOM 更新而改配置, 不动码。
// 默认值=MOM 服务业 WP levy(2026): T1≤10% $450/$300, T2≤25% $600/$400, T3≤35% $800/$600。
type LevyTier = { maxBps: number; wpBasicCents: number; wpHigherCents: number };
type LevyConfig = { sector: string; drcBps: number; spCents: number; tiers: LevyTier[] };

const DEFAULT_LEVY_CONFIG: LevyConfig = {
  sector: "services",
  drcBps: 3500,
  spCents: 65000, // S Pass 服务业(暂用单一档;S Pass 有独立 sub-DRC, 见 rules_json 可覆盖)
  tiers: [
    { maxBps: 1000, wpBasicCents: 45000, wpHigherCents: 30000 },
    { maxBps: 2500, wpBasicCents: 60000, wpHigherCents: 40000 },
    { maxBps: 3500, wpBasicCents: 80000, wpHigherCents: 60000 }
  ]
};

async function loadLevyConfig(c: Ctx): Promise<LevyConfig> {
  const row = await first<{ rules_json: string }>(c, "SELECT rules_json FROM payroll_rule_versions WHERE id = 'manual_current_levy'");
  if (!row?.rules_json) return DEFAULT_LEVY_CONFIG;
  try {
    const j = JSON.parse(row.rules_json) as Record<string, unknown>;
    const rawTiers = Array.isArray(j.tiers) ? (j.tiers as Record<string, unknown>[]) : null;
    if (rawTiers && rawTiers.length > 0) {
      return {
        sector: typeof j.sector === "string" ? j.sector : "services",
        drcBps: Number(j.drc_bps ?? 3500),
        spCents: Number(j.sp_cents ?? 65000),
        tiers: rawTiers.map((t) => ({ maxBps: Number(t.max_bps), wpBasicCents: Number(t.wp_basic_cents), wpHigherCents: Number(t.wp_higher_cents) }))
      };
    }
  } catch {
    /* rules_json 损坏 → 用默认 */
  }
  return DEFAULT_LEVY_CONFIG;
}

type LevyAssignment = {
  tier: number;
  cents: number;
  workPassId: string;
  passType: string;
  skillTier: string | null;
  totalWorkforce: number;
  foreignCount: number;
};

// 在公司(entity)层一次性给每个 levy-liable 外劳分配 tier 与月 levy。
async function computeEntityLevyTiers(c: Ctx, entityId: string, periodStart: string, config: LevyConfig): Promise<Map<string, LevyAssignment>> {
  // 公司总员工(含本地+外劳),经 primary_store → stores.entity_id 关联到该 entity。
  const totalRow = await first<{ n: number }>(
    c,
    `SELECT COUNT(*) AS n FROM staff s JOIN stores st ON st.id = s.primary_store_id
     WHERE st.entity_id = ? AND s.status = 'active'`,
    entityId
  );
  const totalWorkforce = Number(totalRow?.n ?? 0);
  // 计 levy 的外劳:active 的 WP/SP 准证;按 issued_at 稳定排序(决定边际 tier 次序)。
  const passes = await all<{ staff_id: string; work_pass_id: string; pass_type: string; skill: string | null }>(
    c,
    `SELECT wp.staff_id, wp.id AS work_pass_id, wp.pass_type, wp.levy_skill_tier AS skill
     FROM staff_work_passes wp
     JOIN staff s ON s.id = wp.staff_id
     JOIN stores st ON st.id = s.primary_store_id
     WHERE st.entity_id = ? AND s.status = 'active' AND wp.mom_status = 'active'
       AND wp.pass_type IN ('wp', 'sp') AND (wp.expires_at IS NULL OR wp.expires_at >= ?)
     ORDER BY wp.issued_at ASC, wp.staff_id ASC`,
    entityId,
    periodStart
  );
  const seen = new Set<string>();
  const foreign = passes.filter((p) => (seen.has(p.staff_id) ? false : (seen.add(p.staff_id), true)));
  const map = new Map<string, LevyAssignment>();
  const tiers = config.tiers;
  for (let i = 0; i < foreign.length; i++) {
    const fw = foreign[i]!;
    const rank = i + 1; // 1-indexed:该外劳累计排名
    const propBps = totalWorkforce > 0 ? Math.ceil((rank / totalWorkforce) * 10000) : 10000;
    let tierIdx = tiers.findIndex((t) => propBps <= t.maxBps);
    if (tierIdx === -1) tierIdx = tiers.length - 1; // 超 DRC 仍按最高档(已雇佣的照付)
    const t = tiers[tierIdx]!;
    const cents = fw.pass_type === "sp" ? config.spCents : fw.skill === "higher_skilled" ? t.wpHigherCents : t.wpBasicCents;
    map.set(fw.staff_id, { tier: tierIdx + 1, cents, workPassId: fw.work_pass_id, passType: fw.pass_type, skillTier: fw.skill, totalWorkforce, foreignCount: foreign.length });
  }
  return map;
}

function registerReportsSettings(app: App): void {
  app.get("/api/reports/daily", async (c) => reportRevenue(c, "daily"));
  app.get("/api/reports/revenue", async (c) => reportRevenue(c, "revenue"));
  app.get("/api/reports/payroll", async (c) => {
    const user = await guard(c, ["owner", "payroll_admin", "accountant"]);
    if (user instanceof Response) return user;
    // P0-8: non-owner must be scoped to their own entities (payroll_items.entity_id);
    // empty entity scope → 403 SCOPE_REQUIRED. owner is global.
    let scopeSql = "";
    const scopeValues: string[] = [];
    if (!isGlobalStoreUser(user)) {
      if (user.entityIds.length === 0) return jsonError(c, 403, "SCOPE_REQUIRED");
      scopeSql = ` AND pi.entity_id IN (${user.entityIds.map(() => "?").join(", ")})`;
      scopeValues.push(...user.entityIds);
      // Codex P0: 同 entity 内还要按 store 限(否则泄露店内其他店的 payroll_items)。
      if (user.storeIds.length > 0) {
        scopeSql += ` AND (pi.primary_store_id IS NULL OR pi.primary_store_id IN (${user.storeIds.map(() => "?").join(", ")}))`;
        scopeValues.push(...user.storeIds);
      }
    }
    const rows = await all<Row>(
      c,
      `SELECT pi.*, s.preferred_name
       FROM payroll_items pi JOIN staff s ON s.id = pi.staff_id
       WHERE 1 = 1${scopeSql}
       ORDER BY pi.created_at DESC LIMIT 500`,
      ...scopeValues
    );
    return c.json({ ok: true, rows });
  });
  app.get("/api/audit", async (c) => {
    const user = await guard(c, ["owner", "accountant", "payroll_admin"]);
    if (user instanceof Response) return user;
    const limit = Math.min(Number(c.req.query("limit") ?? 100), 500);
    // P2-5: non-owner only sees audit rows inside their store/entity scope.
    // Global NULL+NULL rows (no store_id and no entity_id) are owner-only.
    if (isGlobalStoreUser(user)) {
      return c.json({ ok: true, audit_logs: await listTable(c, "audit_logs", "occurred_at DESC") });
    }
    const clauses: string[] = [];
    const values: string[] = [];
    if (user.storeIds.length > 0) {
      clauses.push(`store_id IN (${user.storeIds.map(() => "?").join(", ")})`);
      values.push(...user.storeIds);
    }
    if (user.entityIds.length > 0) {
      clauses.push(`entity_id IN (${user.entityIds.map(() => "?").join(", ")})`);
      values.push(...user.entityIds);
    }
    if (clauses.length === 0) return jsonError(c, 403, "SCOPE_REQUIRED");
    const rows = await all<Row>(
      c,
      `SELECT * FROM audit_logs WHERE (${clauses.join(" OR ")}) ORDER BY occurred_at DESC LIMIT ?`,
      ...values,
      limit
    );
    return c.json({ ok: true, audit_logs: rows });
  });

  app.get("/api/settings/stores", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "accountant"]);
    if (user instanceof Response) return user;
    // owner is global. Non-owner users only see their own entities/stores and
    // the opening hours / holidays of those stores. An IN (...) over an empty
    // scope degrades to `1 = 0`, returning nothing rather than everything.
    const inClause = (ids: string[]): { sql: string; values: string[] } =>
      ids.length === 0 ? { sql: "1 = 0", values: [] } : { sql: `IN (${ids.map(() => "?").join(", ")})`, values: ids };
    if (isGlobalStoreUser(user)) {
      return c.json({
        ok: true,
        entities: await all<Row>(c, "SELECT * FROM entities ORDER BY legal_name"),
        stores: await all<Row>(c, "SELECT * FROM stores ORDER BY display_name"),
        opening_hours: await all<Row>(c, "SELECT * FROM store_opening_hours ORDER BY store_id, weekday"),
        holidays: await all<Row>(c, "SELECT * FROM store_holidays ORDER BY holiday_date DESC")
      });
    }
    const entityScope = inClause(user.entityIds);
    const storeScope = inClause(user.storeIds);
    return c.json({
      ok: true,
      entities: await all<Row>(c, `SELECT * FROM entities WHERE id ${entityScope.sql} ORDER BY legal_name`, ...entityScope.values),
      stores: await all<Row>(c, `SELECT * FROM stores WHERE id ${storeScope.sql} ORDER BY display_name`, ...storeScope.values),
      opening_hours: await all<Row>(c, `SELECT * FROM store_opening_hours WHERE store_id ${storeScope.sql} ORDER BY store_id, weekday`, ...storeScope.values),
      holidays: await all<Row>(c, `SELECT * FROM store_holidays WHERE store_id ${storeScope.sql} ORDER BY holiday_date DESC`, ...storeScope.values)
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
  // P1-6: user detail (roles + store access) for the admin user drawer.
  app.get("/api/users/:id", async (c) => {
    const user = await guard(c, ["owner", "area_manager"]);
    if (user instanceof Response) return user;
    const id = c.req.param("id");
    const target = await first<Row>(
      c,
      "SELECT id, login_name, display_name, phone_e164, email, status, last_login_at, staff_id, password_changed_at, created_at, updated_at FROM users WHERE id = ?",
      id
    );
    if (!target) return jsonError(c, 404, "NOT_FOUND");
    return c.json({
      ok: true,
      user: target,
      roles: await all<Row>(c, "SELECT id, role, scope_type, scope_id, granted_by, granted_at, expires_at FROM user_roles WHERE user_id = ? ORDER BY role", id),
      store_access: await all<Row>(c, "SELECT id, store_id, access_level, can_pos, can_manage_appointments, can_manage_staff, can_view_reports, can_run_payroll FROM user_store_access WHERE user_id = ? ORDER BY store_id", id)
    });
  });
  // P1-6: deactivate / reactivate. owner-only; bumps session_version so any
  // live session for a deactivated user is invalidated. Uses 'disabled' (the
  // users.status CHECK allows only active/locked/disabled — there is no
  // 'inactive' value in the schema).
  app.post("/api/users/:id/deactivate", async (c) => {
    const user = await guard(c, ["owner"]);
    if (user instanceof Response) return user;
    const id = c.req.param("id");
    if (id === user.id) return jsonError(c, 422, "CANNOT_DEACTIVATE_SELF");
    const target = await first<{ id: string; status: string; session_version: number }>(c, "SELECT id, status, session_version FROM users WHERE id = ?", id);
    if (!target) return jsonError(c, 404, "NOT_FOUND");
    await c.env.DB.prepare("UPDATE users SET status = 'disabled', session_version = ?, updated_at = ? WHERE id = ?")
      .bind(Number(target.session_version ?? 0) + 1, nowIso(), id)
      .run();
    await audit(c, { action: "auth.user_deactivated", subjectType: "user", subjectId: id, oldJson: { status: target.status }, newJson: { status: "disabled" } });
    return c.json({ ok: true, user: await first<Row>(c, "SELECT id, login_name, display_name, status, updated_at FROM users WHERE id = ?", id) });
  });
  app.post("/api/users/:id/reactivate", async (c) => {
    const user = await guard(c, ["owner"]);
    if (user instanceof Response) return user;
    const id = c.req.param("id");
    const target = await first<{ id: string; status: string }>(c, "SELECT id, status FROM users WHERE id = ?", id);
    if (!target) return jsonError(c, 404, "NOT_FOUND");
    await patchRow(c, "users", id, { status: "active" });
    await audit(c, { action: "auth.user_reactivated", subjectType: "user", subjectId: id, oldJson: { status: target.status }, newJson: { status: "active" } });
    return c.json({ ok: true, user: await first<Row>(c, "SELECT id, login_name, display_name, status, updated_at FROM users WHERE id = ?", id) });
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
    "/api/attendance/export",
    "/api/commission/export",
    "/api/payroll/runs/:id/export-bank",
    "/api/payroll/runs/:id/export-cpf-sdl",
    "/api/reports/daily/export",
    "/api/reports/revenue/export",
    "/api/reports/payroll/export",
    "/api/audit/export"
  ]) {
    app.get(exportPath, exportStub);
  }
}

// Shared export-contract stub. P2-1/P2-2: /api/orders/export and
// /api/staff/export are registered inside registerOrders / registerStaffAttendance
// BEFORE their `/:id` routes so the static `export` segment is not swallowed by
// the `:id` param matcher. They reuse this handler.
async function exportStub(c: Ctx) {
  const user = await guard(c, ["owner", "area_manager", "store_manager", "payroll_admin", "accountant"]);
  if (user instanceof Response) return user;
  return c.json({ ok: true, export_url: null, message: "Export job contract is registered; file generation is next step." });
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
  const colRows = await all<{ name: string }>(c, `SELECT name FROM pragma_table_info('${table}')`);
  const allowedCols = new Set(colRows.map((x) => x.name));
  const row: Record<string, unknown> = { id: rowId, created_at: nowIso(), updated_at: nowIso() };
  for (const [key, value] of Object.entries(body)) {
    if (key === "id") continue;
    if (!allowedCols.has(key)) continue;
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
  registerPayments(app);
  registerCustomers(app);
  registerStaffAttendance(app);
  registerCommissionPayroll(app);
  registerReportsSettings(app);
}
