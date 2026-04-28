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
  purpose?: "password-change";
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

function nowIso(): string {
  return new Date().toISOString();
}

function newId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID()}`;
}

function normalizeRole(role: string | null | undefined): string {
  if (!role) return "";
  return ROLE_ALIASES[role] ?? role;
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
  const secure = shouldUseSecureCookie(c.env) ? "; Secure" : "";
  return `salon_os_session=${encodeURIComponent(token)}; HttpOnly${secure}; SameSite=Lax; Path=/; Max-Age=${maxAgeSeconds}${domain}`;
}

function clearSessionCookie(c: Ctx): string {
  const domain = c.env.AUTH_COOKIE_DOMAIN ? `; Domain=${c.env.AUTH_COOKIE_DOMAIN}` : "";
  const secure = shouldUseSecureCookie(c.env) ? "; Secure" : "";
  return `salon_os_session=; HttpOnly${secure}; SameSite=Lax; Path=/; Max-Age=0${domain}`;
}

function shouldUseSecureCookie(env: Env): boolean {
  if (env.AUTH_COOKIE_DOMAIN) return true;
  if (env.APP_ENV === "production") return true;
  return (env.PUBLIC_BASE_URL ?? "").startsWith("https://");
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
  return {
    id: payload.sub,
    role: normalizeRole(payload.role),
    name: payload.name,
    loginName: payload.login_name,
    storeIds: payload.storeId ? [payload.storeId] : [],
    entityIds: payload.entityIds ?? [],
    purpose: payload.purpose
  };
}

function can(user: SessionUser, roles: string[]): boolean {
  return user.role === "owner" || roles.includes(user.role);
}

async function guard(
  c: Ctx,
  roles: string[],
  options: { allowPasswordChangeSession?: boolean } = {}
): Promise<SessionUser | Response> {
  const user = await resolveUser(c);
  if (!user) return jsonError(c, 401, "UNAUTHORIZED");
  c.set("user", user);
  if (user.purpose === "password-change" && !options.allowPasswordChangeSession) {
    return jsonError(c, 403, "PASSWORD_CHANGE_REQUIRED");
  }
  if (!can(user, roles)) return jsonError(c, 403, "ROLE_FORBIDDEN");
  return user;
}

function storeAllowed(user: SessionUser, storeId: string | null): boolean {
  return user.role === "owner" || !storeId || user.storeIds.length === 0 || user.storeIds.includes(storeId);
}

const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;

function reportDateRange(c: Ctx): { from: string; to: string } | Response {
  const from = c.req.query("from") ?? "";
  const to = c.req.query("to") ?? "";
  if (!DATE_ONLY_RE.test(from)) return jsonError(c, 400, "INVALID_FROM");
  if (!DATE_ONLY_RE.test(to)) return jsonError(c, 400, "INVALID_TO");
  if (from > to) return jsonError(c, 400, "FROM_AFTER_TO");
  return { from, to };
}

function reportStoreId(c: Ctx, user: SessionUser): string | null {
  const requested = c.req.query("store_id") ?? c.req.query("storeId") ?? null;
  return requested ?? (user.role === "store_manager" ? user.storeIds[0] ?? null : null);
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

type AttendanceAnomalyInput = {
  type: string;
  severity: "low" | "medium" | "high";
  scoreDelta: number;
  details?: Record<string, unknown>;
};

type ClockTicketRow = {
  id: string;
  store_id: string;
  pos_id: string;
  expires_at: string;
  consumed_at: string | null;
};

type PosTerminalRow = {
  id: string;
  store_id: string;
  terminal_secret_hash: string;
  trust_status: string;
};

type AttendancePayrollSummary = {
  basicPayCents: number;
  hourlyPayCents: number;
  otPayCents: number;
  deductionCents: number;
  summary: Record<string, number | string>;
};

const ATTENDANCE_POLICY = {
  lateGraceMinutes: 5,
  earlyLeaveGraceMinutes: 5,
  otGraceMinutes: 15,
  lateDeductionCentsPerMinute: 100,
  lateDeductionCapCents: 6000
};

function randomHex(bytes = 32): string {
  const buf = new Uint8Array(bytes);
  crypto.getRandomValues(buf);
  return Array.from(buf)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function sha256Hex(value: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function numberValue(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value))) {
    return Number(value);
  }
  return null;
}

function minutesBetween(start: string | null | undefined, end: string | null | undefined): number {
  if (!start || !end) return 0;
  const startMs = Date.parse(start);
  const endMs = Date.parse(end);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return 0;
  return Math.max(0, Math.round((endMs - startMs) / 60000));
}

function centsFromMinutes(minutes: number, hourlyRateCents: number, multiplierBps = 10000): number {
  return Math.max(0, Math.round((minutes * hourlyRateCents * multiplierBps) / 60 / 10000));
}

function objectValue(body: Record<string, unknown>, key: string): Record<string, unknown> | null {
  const value = body[key];
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

function clientIp(c: Ctx): string | null {
  return c.req.header("cf-connecting-ip") ?? c.req.header("x-forwarded-for") ?? null;
}

function normalizeClockEventType(body: Record<string, unknown>): string {
  const raw = (str(body, "event_type") ?? str(body, "type") ?? "clock_in").toLowerCase();
  switch (raw) {
    case "in":
    case "clock-in":
    case "clockin":
      return "clock_in";
    case "out":
    case "clock-out":
    case "clockout":
      return "clock_out";
    case "break-start":
    case "breakstart":
      return "break_start";
    case "break-end":
    case "breakend":
      return "break_end";
    default:
      return raw;
  }
}

function parseClockTicket(raw: string | null): string | null {
  if (!raw) return null;
  if (raw.startsWith("att_")) return raw;
  try {
    const parsed = new URL(raw);
    return (
      parsed.searchParams.get("ticket") ??
      parsed.searchParams.get("qr_ticket") ??
      parsed.searchParams.get("t")
    );
  } catch {
    return null;
  }
}

function ticketFromClockBody(body: Record<string, unknown>): string | null {
  return parseClockTicket(str(body, "ticket") ?? str(body, "qr") ?? str(body, "qr_ticket"));
}

function terminalCode(input: string | null, fallback: string): string {
  return (input ?? fallback)
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64) || fallback;
}

async function findPosTerminal(c: Ctx, id: string): Promise<PosTerminalRow | null> {
  return first<PosTerminalRow>(
    c,
    "SELECT id, store_id, terminal_secret_hash, trust_status FROM pos_terminals WHERE id = ?",
    id
  );
}

async function verifyPosTerminalSecret(
  terminal: PosTerminalRow,
  terminalSecret: string | null
): Promise<boolean> {
  return Boolean(terminalSecret) && (await sha256Hex(terminalSecret as string)) === terminal.terminal_secret_hash;
}

function addClockAnomaly(
  anomalies: AttendanceAnomalyInput[],
  type: string,
  severity: AttendanceAnomalyInput["severity"],
  scoreDelta: number,
  details?: Record<string, unknown>
): void {
  anomalies.push({ type, severity, scoreDelta, details });
}

async function scoreClockAttempt(
  c: Ctx,
  input: {
    staffId: string;
    deviceFingerprint: string | null;
    deviceInfo: Record<string, unknown> | null;
    gps: { lat: number | null; lng: number | null; accuracy: number | null };
    ip: string | null;
  }
): Promise<{ confidence: number; anomalies: AttendanceAnomalyInput[] }> {
  const anomalies: AttendanceAnomalyInput[] = [];

  if (!input.deviceFingerprint) {
    addClockAnomaly(anomalies, "missing_device_fingerprint", "high", -35);
  } else {
    const binding = await first<{ id: string; trust_status: string }>(
      c,
      "SELECT id, trust_status FROM staff_device_bindings WHERE staff_id = ? AND device_fingerprint = ?",
      input.staffId,
      input.deviceFingerprint
    );
    const now = nowIso();
    if (!binding) {
      await insertRow(c, "staff_device_bindings", {
        id: newId("dev"),
        staff_id: input.staffId,
        device_fingerprint: input.deviceFingerprint,
        trust_status: "pending",
        browser_json: jsonText(input.deviceInfo),
        first_seen_at: now,
        last_seen_at: now,
        created_at: now,
        updated_at: now
      });
      addClockAnomaly(anomalies, "new_device", "medium", -20, {
        device_fingerprint: input.deviceFingerprint
      });
    } else {
      await patchRow(c, "staff_device_bindings", binding.id, {
        browser_json: jsonText(input.deviceInfo),
        last_seen_at: now
      });
      if (binding.trust_status === "blocked") {
        addClockAnomaly(anomalies, "blocked_device", "high", -60, {
          device_fingerprint: input.deviceFingerprint
        });
      }
    }

    const shared = await first<{ staff_id: string }>(
      c,
      `SELECT staff_id FROM staff_device_bindings
       WHERE device_fingerprint = ? AND staff_id != ? LIMIT 1`,
      input.deviceFingerprint,
      input.staffId
    );
    if (shared) {
      addClockAnomaly(anomalies, "device_seen_on_other_staff", "high", -40, {
        other_staff_id: shared.staff_id
      });
    }
  }

  if (input.gps.lat === null || input.gps.lng === null) {
    addClockAnomaly(anomalies, "missing_gps", "low", -10);
  } else if (input.gps.accuracy !== null && input.gps.accuracy > 150) {
    addClockAnomaly(anomalies, "low_gps_accuracy", "low", -5, {
      accuracy_m: input.gps.accuracy
    });
  }

  if (input.ip) {
    const recentIps = await all<{ client_ip: string }>(
      c,
      `SELECT DISTINCT client_ip FROM attendance_logs
       WHERE staff_id = ? AND client_ip IS NOT NULL
       ORDER BY event_at DESC LIMIT 5`,
      input.staffId
    );
    if (recentIps.length > 0 && !recentIps.some((row) => row.client_ip === input.ip)) {
      addClockAnomaly(anomalies, "ip_changed", "low", -10);
    }
  }

  const score = Math.max(0, Math.min(100, 100 + anomalies.reduce((sum, a) => sum + a.scoreDelta, 0)));
  return { confidence: score, anomalies };
}

async function insertAttendanceAnomalies(
  c: Ctx,
  input: {
    attendanceLogId: string;
    staffId: string;
    storeId: string;
    anomalies: AttendanceAnomalyInput[];
  }
): Promise<void> {
  for (const anomaly of input.anomalies) {
    await insertRow(c, "attendance_anomalies", {
      id: newId("attanom"),
      attendance_log_id: input.attendanceLogId,
      staff_id: input.staffId,
      store_id: input.storeId,
      anomaly_type: anomaly.type,
      severity: anomaly.severity,
      score_delta: anomaly.scoreDelta,
      details_json: jsonText(anomaly.details ?? {}),
      created_at: nowIso()
    });
  }
}

function gstCents(netCents: number, gstMode: string | null, gstRateBps: number): number {
  if (gstMode === "exempt" || gstRateBps <= 0) return 0;
  if (gstMode === "exclusive") return percent(netCents, gstRateBps);
  return netCents - Math.round((netCents * 10000) / (10000 + gstRateBps));
}

function wireOrderStatus(status: string | null | undefined): string {
  if (status === "voided") return "void";
  if (status === "refunded") return "refunded";
  return "posted";
}

function wireOrderKind(itemTypes: string | null | undefined, status: string | null | undefined): string {
  if (status === "refunded") return "refund";
  const types = new Set((itemTypes ?? "").split(",").filter(Boolean));
  if (types.has("card_topup")) return "topup";
  if (types.has("card_sale")) return "open_card";
  if (types.has("package")) return "package_sale";
  return "consume";
}

function wireOrderListRow(row: Row): Row {
  const kind = wireOrderKind(row.item_types as string | null, row.status as string | null);
  const status = wireOrderStatus(row.status as string | null);
  return {
    id: (row.id ?? null) as RowValue,
    legacy_id: (row.legacy_id ?? null) as RowValue,
    order_number: (row.order_no ?? null) as RowValue,
    business_date: (row.business_date ?? null) as RowValue,
    transaction_at: (row.closed_at ?? row.opened_at ?? row.created_at) as RowValue,
    customer_id: (row.customer_id ?? null) as RowValue,
    customer_name: (row.customer_name ?? null) as RowValue,
    store_id: (row.store_id ?? null) as RowValue,
    kind,
    status,
    gross_cents: String(Number(row.subtotal_cents ?? 0)),
    discount_cents: String(Number(row.item_discount_cents ?? 0) + Number(row.order_discount_cents ?? 0)),
    gst_cents: String(Number(row.gst_cents ?? 0)),
    net_cents: String(Number(row.total_cents ?? 0)),
    is_refund: kind === "refund" ? 1 : 0
  };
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
    const user = await first<{
      id: string;
      login_name: string;
      display_name: string;
      password_hash: string;
      status: string;
      password_changed_at: string | null;
    }>(
      c,
      "SELECT id, login_name, display_name, password_hash, status, password_changed_at FROM users WHERE login_name = ?",
      loginName
    );
    if (!user || user.status !== "active") return jsonError(c, 401, "INVALID_LOGIN");
    const ok = await verifyPassword(password, user.password_hash);
    if (!ok) {
      await c.env.DB.prepare(
        "UPDATE users SET failed_login_count = failed_login_count + 1, updated_at = ? WHERE id = ?"
      )
        .bind(nowIso(), user.id)
        .run();
      return jsonError(c, 401, "INVALID_LOGIN");
    }
    const roles = await all<{ role: string; scope_type: string; scope_id: string | null }>(
      c,
      "SELECT role, scope_type, scope_id FROM user_roles WHERE user_id = ? AND (expires_at IS NULL OR expires_at > ?)",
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
    const entityIds = roles
      .filter((row) => row.scope_type === "entity" && row.scope_id)
      .map((row) => row.scope_id as string);
    const iat = Math.floor(Date.now() / 1000);
    const mustChangePassword = !user.password_changed_at;
    const payload: JwtPayload = {
      sub: user.id,
      role: webRole,
      name: user.display_name,
      login_name: user.login_name,
      storeId: storeAccess[0]?.store_id ?? null,
      entityIds,
      purpose: mustChangePassword ? "password-change" : undefined,
      iat,
      exp: iat + (mustChangePassword ? 5 * 60 : 60 * 60 * 12)
    };
    const secret = c.env.JWT_SECRET;
    if (!secret) return jsonError(c, 500, "JWT_SECRET_MISSING");
    const token = await signJwt(payload, secret);
    await c.env.DB.prepare(
      "UPDATE users SET failed_login_count = 0, locked_until = NULL, last_login_at = ?, updated_at = ? WHERE id = ?"
    )
      .bind(nowIso(), nowIso(), user.id)
      .run();
    c.header("set-cookie", sessionCookie(c, token, mustChangePassword ? 5 * 60 : 60 * 60 * 12));
    c.set("user", {
      id: user.id,
      role,
      name: user.display_name,
      loginName: user.login_name,
      storeIds: storeAccess.map((row) => row.store_id),
      entityIds,
      purpose: payload.purpose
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
        storeId: storeAccess[0]?.store_id ?? null,
        entityIds
      },
      store_access: storeAccess,
      must_change_password: mustChangePassword,
      mustChangePassword
    });
  };

  app.post("/api/auth/login", handleLogin);
  app.post("/auth/login", handleLogin);

  const handleMe = async (c: Ctx) => {
    const user = await guard(c, ALL_ROLES, { allowPasswordChangeSession: true });
    if (user instanceof Response) return user;
    return c.json({
      ok: true,
      session: {
        userId: user.id,
        role: toWebRole(user.role),
        name: user.name,
        login_name: user.loginName,
        storeId: user.storeIds[0] ?? null,
        entityIds: user.entityIds
      }
    });
  };

  app.get("/api/auth/me", handleMe);
  app.get("/auth/me", handleMe);

  const handleChangePassword = async (c: Ctx) => {
    const user = await guard(c, ALL_ROLES, { allowPasswordChangeSession: true });
    if (user instanceof Response) return user;
    const body = await readBody(c);
    const current = str(body, "current_password") ?? str(body, "currentPassword");
    const next = str(body, "new_password") ?? str(body, "newPassword");
    const confirm = str(body, "confirm_password") ?? str(body, "confirmPassword") ?? next;
    if (!current || !next || next !== confirm) return jsonError(c, 422, "PASSWORD_CONFIRMATION_FAILED");
    if (next.length < 6) return jsonError(c, 422, "TOO_SHORT");
    if (next === "000000") return jsonError(c, 422, "NEW_IS_INITIAL");
    const row = await first<{ password_hash: string }>(c, "SELECT password_hash FROM users WHERE id = ?", user.id);
    if (!row || !(await verifyPassword(current, row.password_hash))) {
      return jsonError(c, 403, "CURRENT_PASSWORD_INVALID");
    }
    if (await verifyPassword(next, row.password_hash)) {
      return jsonError(c, 422, "SAME_AS_CURRENT");
    }
    const passwordHash = await hashPassword(next);
    await patchRow(c, "users", user.id, {
      password_hash: passwordHash,
      password_changed_at: nowIso()
    });
    const iat = Math.floor(Date.now() / 1000);
    const secret = c.env.JWT_SECRET;
    if (secret) {
      const token = await signJwt(
        {
          sub: user.id,
          role: toWebRole(user.role),
          name: user.name,
          login_name: user.loginName,
          storeId: user.storeIds[0] ?? null,
          entityIds: user.entityIds,
          iat,
          exp: iat + 60 * 60 * 12
        },
        secret
      );
      c.header("set-cookie", sessionCookie(c, token, 60 * 60 * 12));
    }
    await audit(c, { action: "auth.password_changed", subjectType: "user", subjectId: user.id });
    return c.json({ ok: true, password_changed_at: nowIso() });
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
    if (!storeAllowed(user, requestedStoreId)) return jsonError(c, 403, "STORE_FORBIDDEN");
    const storeId = requestedStoreId || (user.role === "store_manager" ? user.storeIds[0] ?? null : null);
    const orderWhere = storeId ? " AND store_id = ?" : "";
    const customerWhere = storeId ? " AND home_store_id = ?" : "";
    const orderBind = storeId ? [storeId] : [];
    const customerBind = storeId ? [storeId] : [];
    const membersTotal = await first<{ n: number }>(
      c,
      `SELECT COUNT(*) AS n FROM customers WHERE status = 'active'${customerWhere}`,
      ...customerBind
    );
    const membersActive30d = await first<{ n: number }>(
      c,
      `SELECT COUNT(*) AS n FROM customers
        WHERE status = 'active'
          AND updated_at >= datetime('now', '-30 days')${customerWhere}`,
      ...customerBind
    );
    const ordersToday = await first<{ n: number }>(
      c,
      `SELECT COUNT(*) AS n FROM orders
        WHERE business_date = date('now', '+8 hours')
          AND status IN ('closed', 'unpaid')${orderWhere}`,
      ...orderBind
    );
    const ordersThisMonth = await first<{ n: number }>(
      c,
      `SELECT COUNT(*) AS n FROM orders
        WHERE business_date >= date('now', '+8 hours', 'start of month')
          AND business_date <= date('now', '+8 hours')
          AND status IN ('closed', 'unpaid')${orderWhere}`,
      ...orderBind
    );
    const revenueToday = await first<{ n: number }>(
      c,
      `SELECT COALESCE(SUM(total_cents), 0) AS n FROM orders
        WHERE business_date = date('now', '+8 hours')
          AND status = 'closed'${orderWhere}`,
      ...orderBind
    );
    const revenueThisMonth = await first<{ n: number }>(
      c,
      `SELECT COALESCE(SUM(total_cents), 0) AS n FROM orders
        WHERE business_date >= date('now', '+8 hours', 'start of month')
          AND business_date <= date('now', '+8 hours')
          AND status = 'closed'${orderWhere}`,
      ...orderBind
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
    const storeId = c.req.query("store_id") ?? c.req.query("storeId") ?? user.storeIds[0] ?? null;
    if (!storeAllowed(user, storeId)) return jsonError(c, 403, "SCOPE_MISMATCH");
    const storeWhere = storeId ? "store_id = ?" : "1 = 1";
    const values = storeId ? [storeId] : [];
    const sales = await first<{ total: number; paid: number }>(
      c,
      `SELECT COALESCE(SUM(total_cents), 0) AS total, COALESCE(SUM(paid_cents), 0) AS paid
       FROM orders WHERE ${storeWhere} AND business_date = ? AND status != 'voided'`,
      ...values,
      date
    );
    const appointments = await first<{ count: number }>(
      c,
      `SELECT COUNT(*) AS count FROM appointments WHERE ${storeWhere} AND start_at >= ? AND start_at < ?`,
      ...values,
      `${date}T00:00:00.000Z`,
      `${date}T23:59:59.999Z`
    );
    const unpaid = await first<{ count: number }>(
      c,
      `SELECT COUNT(*) AS count FROM orders WHERE ${storeWhere} AND business_date = ? AND balance_due_cents > 0`,
      ...values,
      date
    );
    const missingClock = await first<{ count: number }>(
      c,
      `SELECT COUNT(*) AS count FROM attendance_days WHERE ${storeWhere} AND work_date = ? AND status = 'incomplete'`,
      ...values,
      date
    );
    return c.json({
      ok: true,
      date,
      store_id: storeId,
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
    const storeId = c.req.query("store_id") ?? user.storeIds[0] ?? null;
    if (!storeAllowed(user, storeId)) return jsonError(c, 403, "SCOPE_MISMATCH");
    const rows = await all<Row>(
      c,
      `SELECT a.*, c.display_name AS customer_name
       FROM appointments a
       LEFT JOIN customers c ON c.id = a.customer_id
       WHERE (? IS NULL OR a.store_id = ?)
       ORDER BY a.start_at ASC LIMIT 500`,
      storeId,
      storeId
    );
    return c.json({ ok: true, appointments: rows });
  });

  app.get("/api/appointments/availability", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "store_manager", "cashier"]);
    if (user instanceof Response) return user;
    const storeId = c.req.query("store_id") ?? user.storeIds[0] ?? null;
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
    const storeId = str(body, "store_id") ?? user.storeIds[0] ?? null;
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
    const storeId = c.req.query("store_id") ?? c.req.query("storeId") ?? user.storeIds[0] ?? null;
    if (!storeAllowed(user, storeId)) return jsonError(c, 403, "SCOPE_MISMATCH");
    const q = (c.req.query("q") ?? "").trim().toLowerCase();
    const from = c.req.query("from") ?? null;
    const to = c.req.query("to") ?? null;
    const kind = c.req.query("kind") ?? null;
    const status = c.req.query("status") ?? null;
    const page = Math.max(1, Number.parseInt(c.req.query("page") ?? "1", 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(c.req.query("limit") ?? "20", 10) || 20));
    const filters: string[] = ["(? IS NULL OR o.store_id = ?)"];
    const values: unknown[] = [storeId, storeId];
    if (from) {
      filters.push("o.business_date >= ?");
      values.push(from);
    }
    if (to) {
      filters.push("o.business_date <= ?");
      values.push(to);
    }
    if (q) {
      filters.push("(lower(o.order_no) LIKE ? OR lower(COALESCE(o.legacy_id, '')) LIKE ? OR lower(COALESCE(c.display_name, '')) LIKE ?)");
      values.push(`%${q}%`, `%${q}%`, `%${q}%`);
    }
    if (status === "void") {
      filters.push("o.status = 'voided'");
    } else if (status === "refunded") {
      filters.push("o.status = 'refunded'");
    } else if (status === "posted") {
      filters.push("o.status NOT IN ('voided', 'refunded')");
    }
    const rows = await all<Row>(
      c,
      `SELECT o.*, c.display_name AS customer_name, GROUP_CONCAT(DISTINCT oi.item_type) AS item_types
       FROM orders o
       LEFT JOIN customers c ON c.id = o.customer_id
       LEFT JOIN order_items oi ON oi.order_id = o.id
       WHERE ${filters.join(" AND ")}
       GROUP BY o.id
       ORDER BY o.business_date DESC, o.opened_at DESC LIMIT 1000`,
      ...values
    );
    const itemsAll = rows
      .map(wireOrderListRow)
      .filter((row) => (kind ? row.kind === kind : true));
    const offset = (page - 1) * limit;
    const items = itemsAll.slice(offset, offset + limit);
    return c.json({
      ok: true,
      orders: rows,
      total: itemsAll.length,
      page,
      limit,
      items
    });
  });

  app.post("/api/orders", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "store_manager", "cashier"]);
    if (user instanceof Response) return user;
    const body = await readBody(c);
    const storeId = str(body, "store_id") ?? user.storeIds[0] ?? null;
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
    const rawItems = await all<Row>(c, "SELECT * FROM order_items WHERE order_id = ? ORDER BY line_no", orderId);
    const rawPayments = await all<Row>(
      c,
      `SELECT p.*, pm.name AS payment_method_name
       FROM payments p
       LEFT JOIN payment_methods pm ON pm.id = p.payment_method_id
       WHERE p.order_id = ? ORDER BY p.paid_at`,
      orderId
    );
    const store = await first<Row>(c, "SELECT display_name FROM stores WHERE id = ?", order.store_id);
    const customer = order.customer_id
      ? await first<Row>(c, "SELECT display_name FROM customers WHERE id = ?", order.customer_id)
      : null;
    const itemTypes = rawItems.map((item) => String(item.item_type ?? "")).filter(Boolean).join(",");
    const kind = wireOrderKind(itemTypes, order.status as string | null);
    const detail = {
      id: order.id as string,
      order_sn: order.order_no as string,
      legacy_id: order.legacy_id,
      manual_no: order.order_no,
      kind,
      status: wireOrderStatus(order.status as string | null),
      is_refund: kind === "refund" ? 1 : 0,
      transaction_at: (order.closed_at ?? order.opened_at ?? order.created_at) as string,
      business_date: order.business_date as string,
      store_id: order.store_id as string,
      store_name: (store?.display_name ?? null) as string | null,
      entity_id: order.entity_id as string,
      customer_id: order.customer_id as string | null,
      customer_name: (customer?.display_name ?? null) as string | null,
      cashier_id: order.created_by as string | null,
      cashier_name: null,
      operator_id: null,
      operator_name: null,
      legacy_operator_name: null,
      gross_cents: String(Number(order.subtotal_cents ?? 0)),
      discount_cents: String(Number(order.item_discount_cents ?? 0) + Number(order.order_discount_cents ?? 0)),
      gst_cents: String(Number(order.gst_cents ?? 0)),
      net_cents: String(Number(order.total_cents ?? 0)),
      paid_balance_used_cents: "0",
      gift_balance_used_cents: "0",
      remarks: null,
      source: "lean",
      refund_of_order_sn: null,
      refund_of_order_id: null,
      has_active_refund: false,
      refund_sn: null,
      items: rawItems.map((item) => ({
        id: item.id as string,
        product_id: (item.product_id ?? item.service_id ?? item.card_type_id ?? null) as string | null,
        name: item.description_snapshot as string,
        kind: item.item_type as string,
        quantity: Number(item.quantity ?? 0),
        unit_price_cents: String(Number(item.unit_price_cents ?? 0)),
        discount_cents: String(Number(item.discount_cents ?? 0)),
        line_total_cents: String(Number(item.net_cents ?? 0)),
        commission_cents: "0",
        assigned_stylist_id: item.staff_id as string | null,
        assigned_stylist_name: null,
        remarks: null
      })),
      payments: rawPayments.map((payment) => ({
        id: payment.id as string,
        method_id: payment.payment_method_id as string | null,
        method_label: payment.payment_method_name as string | null,
        amount_cents: String(Number(payment.amount_cents ?? 0)),
        card_balance_type: null,
        reference_no: payment.reference_no as string | null,
        posted_at: payment.paid_at as string
      }))
    };
    return c.json({
      ...detail,
      ok: true,
      order,
      raw_items: rawItems,
      raw_payments: rawPayments,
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
    const rows = await all<Row>(
      c,
      `SELECT c.*,
              COALESCE((SELECT SUM(balance_cents) FROM member_cards mc WHERE mc.customer_id = c.id), 0) AS card_balance_cents
       FROM customers c
       WHERE c.display_name LIKE ? OR c.phone_e164 LIKE ?
       ORDER BY c.updated_at DESC LIMIT 300`,
      q,
      q
    );
    return c.json({ ok: true, customers: rows });
  });

  app.get("/api/members", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "store_manager", "cashier"]);
    if (user instanceof Response) return user;
    const storeId = c.req.query("storeId") ?? c.req.query("store_id") ?? (user.role === "store_manager" ? user.storeIds[0] ?? null : null);
    if (!storeAllowed(user, storeId)) return jsonError(c, 403, "SCOPE_MISMATCH");
    const q = (c.req.query("q") ?? "").trim().toLowerCase();
    const page = Math.max(1, Number.parseInt(c.req.query("page") ?? "1", 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(c.req.query("limit") ?? "20", 10) || 20));
    const filters: string[] = ["c.status = 'active'"];
    const values: unknown[] = [];
    if (storeId) {
      filters.push("c.home_store_id = ?");
      values.push(storeId);
    }
    if (q) {
      filters.push("(lower(c.display_name) LIKE ? OR lower(COALESCE(c.phone_e164, '')) LIKE ? OR lower(c.id) LIKE ?)");
      values.push(`%${q}%`, `%${q}%`, `%${q}%`);
    }
    const where = filters.join(" AND ");
    const total = await first<{ total: number }>(
      c,
      `SELECT COUNT(*) AS total FROM customers c WHERE ${where}`,
      ...values
    );
    const rows = await all<Row>(
      c,
      `SELECT c.id,
              c.display_name AS name,
              c.phone_e164 AS phone,
              NULL AS nric_masked,
              NULL AS tier,
              c.created_at AS join_date,
              MAX(o.business_date) AS last_visit_date,
              COALESCE(SUM(CASE WHEN o.status NOT IN ('voided', 'refunded') THEN o.total_cents ELSE 0 END), 0) AS total_spent_cents
       FROM customers c
       LEFT JOIN orders o ON o.customer_id = c.id
       WHERE ${where}
       GROUP BY c.id
       ORDER BY c.updated_at DESC
       LIMIT ? OFFSET ?`,
      ...values,
      limit,
      (page - 1) * limit
    );
    return c.json({
      total: Number(total?.total ?? 0),
      page,
      limit,
      items: rows.map((row) => ({
        id: row.id,
        name: row.name,
        phone: row.phone,
        nric_masked: row.nric_masked,
        tier: row.tier,
        join_date: row.join_date,
        last_visit_date: row.last_visit_date,
        total_spent_cents: String(Number(row.total_spent_cents ?? 0))
      }))
    });
  });

  app.post("/api/customers", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "store_manager", "cashier"]);
    if (user instanceof Response) return user;
    const body = await readBody(c);
    const homeStoreId = str(body, "home_store_id") ?? user.storeIds[0] ?? null;
    if (!storeAllowed(user, homeStoreId)) return jsonError(c, 403, "SCOPE_MISMATCH");
    const id = newId("cust");
    const row = await insertRow(c, "customers", {
      id,
      display_name: strDefault(body, "display_name", "Walk-in customer"),
      phone_e164: str(body, "phone_e164"),
      email: str(body, "email"),
      gender: str(body, "gender"),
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

  app.get("/api/members/:id", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "store_manager", "cashier"]);
    if (user instanceof Response) return user;
    const id = c.req.param("id");
    const customer = await first<Row>(
      c,
      `SELECT c.*, st.display_name AS store_name
       FROM customers c
       LEFT JOIN stores st ON st.id = c.home_store_id
       WHERE c.id = ?`,
      id
    );
    if (!customer) return jsonError(c, 404, "NOT_FOUND");
    if (!storeAllowed(user, customer.home_store_id as string | null)) return jsonError(c, 403, "SCOPE_MISMATCH");
    const metrics = await first<Row>(
      c,
      `SELECT COALESCE(SUM(CASE WHEN status NOT IN ('voided', 'refunded') THEN total_cents ELSE 0 END), 0) AS total_spent_cents,
              COUNT(CASE WHEN status NOT IN ('voided', 'refunded') THEN 1 END) AS order_count,
              MAX(business_date) AS last_visit_date
       FROM orders
       WHERE customer_id = ?`,
      id
    );
    const cards = await all<Row>(
      c,
      `SELECT mc.*, mct.name AS card_type_name
       FROM member_cards mc
       LEFT JOIN member_card_types mct ON mct.id = mc.card_type_id
       WHERE mc.customer_id = ?
       ORDER BY mc.opened_at DESC`,
      id
    );
    return c.json({
      ok: true,
      customer,
      metrics: {
        total_spent_cents: String(Number(metrics?.total_spent_cents ?? 0)),
        order_count: Number(metrics?.order_count ?? 0),
        last_visit_date: metrics?.last_visit_date ?? null,
        card_balance_cents: cards.reduce((sum, card) => sum + Number(card.balance_cents ?? 0), 0),
        bonus_balance_cents: cards.reduce((sum, card) => sum + Number(card.bonus_balance_cents ?? 0), 0)
      },
      cards,
      card_transactions: await all<Row>(
        c,
        "SELECT * FROM card_transactions WHERE customer_id = ? ORDER BY created_at DESC LIMIT 100",
        id
      ),
      orders: await all<Row>(
        c,
        "SELECT * FROM orders WHERE customer_id = ? ORDER BY business_date DESC, created_at DESC LIMIT 100",
        id
      ),
      notes: await all<Row>(
        c,
        "SELECT * FROM customer_notes WHERE customer_id = ? ORDER BY created_at DESC LIMIT 100",
        id
      )
    });
  });

  app.get("/api/customers/:id", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "store_manager", "cashier"]);
    if (user instanceof Response) return user;
    const id = c.req.param("id");
    return c.json({
      ok: true,
      customer: await first<Row>(c, "SELECT * FROM customers WHERE id = ?", id),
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
    const body = await readBody(c);
    await patchRow(c, "customers", id, {
      display_name: str(body, "display_name") ?? undefined,
      phone_e164: str(body, "phone_e164") ?? undefined,
      email: str(body, "email") ?? undefined,
      birthday: str(body, "birthday") ?? undefined,
      preferred_language: str(body, "preferred_language") ?? undefined,
      marketing_consent: body["marketing_consent"] === undefined ? undefined : bool01(body, "marketing_consent"),
      notes: str(body, "notes") ?? undefined
    });
    const newRow = await first<Row>(c, "SELECT * FROM customers WHERE id = ?", id);
    await audit(c, { action: "customer.update_sensitive", subjectType: "customer", subjectId: id, oldJson: oldRow, newJson: newRow });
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

function registerStaffAttendance(app: App): void {
  app.get("/api/staff", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "store_manager", "payroll_admin", "accountant"]);
    if (user instanceof Response) return user;
    const rows = await all<Row>(
      c,
      `SELECT s.*, wp.pass_type, wp.expires_at AS pass_expires_at, et.cpf_status
       FROM staff s
       LEFT JOIN staff_work_passes wp ON wp.staff_id = s.id AND wp.mom_status = 'active'
       LEFT JOIN staff_employment_terms et ON et.staff_id = s.id AND (et.effective_to IS NULL OR et.effective_to >= date('now'))
       ORDER BY s.status, s.preferred_name LIMIT 500`
    );
    return c.json({ ok: true, staff: rows });
  });

  app.get("/api/pos/staff", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "store_manager", "cashier", "staff"]);
    if (user instanceof Response) return user;
    const storeId = c.req.query("store_id") ?? user.storeIds[0] ?? null;
    if (!storeAllowed(user, storeId)) return jsonError(c, 403, "SCOPE_MISMATCH");
    const rows = await all<Row>(
      c,
      `SELECT id, preferred_name, primary_store_id, status
       FROM staff
       WHERE status = 'active' AND (? IS NULL OR primary_store_id = ?)
       ORDER BY preferred_name LIMIT 300`,
      storeId,
      storeId
    );
    return c.json({ ok: true, staff: rows });
  });

  app.post("/api/pos/terminals/register", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "store_manager", "cashier"]);
    if (user instanceof Response) return user;
    const body = await readBody(c);
    const storeId = str(body, "store_id") ?? user.storeIds[0] ?? null;
    if (!storeId) return jsonError(c, 422, "STORE_REQUIRED");
    if (!storeAllowed(user, storeId)) return jsonError(c, 403, "SCOPE_MISMATCH");

    const nativeFingerprint =
      str(body, "native_device_fingerprint") ?? str(body, "device_fingerprint");
    if (!nativeFingerprint) return jsonError(c, 422, "DEVICE_FINGERPRINT_REQUIRED");
    const fingerprintHash = await sha256Hex(nativeFingerprint);
    const snapshot = objectValue(body, "native_snapshot") ?? objectValue(body, "snapshot") ?? {};
    const code = terminalCode(
      str(body, "terminal_code"),
      terminalCode(String(snapshot.hostname ?? "pos-terminal"), "pos-terminal")
    );
    const hasStoredSecret = body.has_terminal_secret === true || body.hasTerminalSecret === true;
    const existing = await first<Row>(
      c,
      `SELECT * FROM pos_terminals
       WHERE store_id = ? AND (native_device_fingerprint_hash = ? OR terminal_code = ?)
       ORDER BY created_at DESC LIMIT 1`,
      storeId,
      fingerprintHash,
      code
    );
    const terminalSecret = !existing || !hasStoredSecret ? `possec_${randomHex(32)}` : null;
    const now = nowIso();
    if (existing) {
      if (existing.trust_status === "blocked") return jsonError(c, 403, "POS_TERMINAL_BLOCKED");
      await patchRow(c, "pos_terminals", existing.id as string, {
        terminal_code: code,
        display_name: str(body, "display_name") ?? existing.display_name,
        ...(terminalSecret ? { terminal_secret_hash: await sha256Hex(terminalSecret) } : {}),
        native_device_fingerprint_hash: fingerprintHash,
        app_version: str(body, "app_version") ?? String(snapshot.appVersion ?? existing.app_version ?? ""),
        os_name: str(body, "os_name") ?? String(snapshot.platform ?? existing.os_name ?? ""),
        os_version: str(body, "os_version") ?? String(snapshot.release ?? existing.os_version ?? ""),
        hostname: str(body, "hostname") ?? String(snapshot.hostname ?? existing.hostname ?? ""),
        capabilities_json: jsonText(objectValue(body, "capabilities") ?? snapshot.capabilities ?? {}),
        trust_status: existing.trust_status === "retired" ? "active" : existing.trust_status,
        registered_by_user_id: existing.registered_by_user_id ?? user.id,
        last_heartbeat_at: now,
        last_public_ip: clientIp(c),
        last_native_snapshot_json: jsonText(snapshot)
      });
      const updated = await first<Row>(c, "SELECT * FROM pos_terminals WHERE id = ?", existing.id as string);
      await audit(c, {
        action: "pos.terminal.register",
        subjectType: "pos_terminal",
        subjectId: existing.id as string,
        storeId,
        oldJson: existing,
        newJson: updated
      });
      return c.json({
        ok: true,
        terminal: updated,
        terminal_secret: terminalSecret,
        rotated_secret: Boolean(terminalSecret)
      });
    }

    const id = newId("posterm");
    const row = await insertRow(c, "pos_terminals", {
      id,
      store_id: storeId,
      terminal_code: code,
      display_name: str(body, "display_name") ?? code,
      terminal_secret_hash: await sha256Hex(terminalSecret as string),
      native_device_fingerprint_hash: fingerprintHash,
      app_version: str(body, "app_version") ?? String(snapshot.appVersion ?? ""),
      os_name: str(body, "os_name") ?? String(snapshot.platform ?? ""),
      os_version: str(body, "os_version") ?? String(snapshot.release ?? ""),
      hostname: str(body, "hostname") ?? String(snapshot.hostname ?? ""),
      capabilities_json: jsonText(objectValue(body, "capabilities") ?? snapshot.capabilities ?? {}),
      trust_status: "active",
      registered_by_user_id: user.id,
      last_heartbeat_at: now,
      last_public_ip: clientIp(c),
      last_native_snapshot_json: jsonText(snapshot),
      created_at: now,
      updated_at: now
    });
    await audit(c, {
      action: "pos.terminal.register",
      subjectType: "pos_terminal",
      subjectId: id,
      storeId,
      newJson: row
    });
    return c.json({ ok: true, terminal: row, terminal_secret: terminalSecret, rotated_secret: true }, 201);
  });

  app.post("/api/pos/terminals/heartbeat", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "store_manager", "cashier"]);
    if (user instanceof Response) return user;
    const body = await readBody(c);
    const terminalId = str(body, "terminal_id") ?? str(body, "pos_id");
    const terminalSecret = str(body, "terminal_secret");
    if (!terminalId || !terminalSecret) return jsonError(c, 422, "TERMINAL_SECRET_REQUIRED");
    const terminal = await findPosTerminal(c, terminalId);
    if (!terminal) return jsonError(c, 404, "POS_TERMINAL_NOT_FOUND");
    if (!storeAllowed(user, terminal.store_id)) return jsonError(c, 403, "SCOPE_MISMATCH");
    if (terminal.trust_status !== "active") return jsonError(c, 403, "POS_TERMINAL_INACTIVE");
    if (!(await verifyPosTerminalSecret(terminal, terminalSecret))) {
      return jsonError(c, 403, "POS_TERMINAL_SECRET_INVALID");
    }
    const snapshot = objectValue(body, "native_snapshot") ?? objectValue(body, "snapshot") ?? {};
    await patchRow(c, "pos_terminals", terminal.id, {
      last_heartbeat_at: nowIso(),
      last_public_ip: clientIp(c),
      last_native_snapshot_json: jsonText(snapshot),
      app_version: str(body, "app_version") ?? String(snapshot.appVersion ?? ""),
      os_name: str(body, "os_name") ?? String(snapshot.platform ?? ""),
      os_version: str(body, "os_version") ?? String(snapshot.release ?? ""),
      hostname: str(body, "hostname") ?? String(snapshot.hostname ?? "")
    });
    return c.json({
      ok: true,
      terminal: await first<Row>(c, "SELECT * FROM pos_terminals WHERE id = ?", terminal.id)
    });
  });

  app.get("/api/employees", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "store_manager", "payroll_admin", "accountant"]);
    if (user instanceof Response) return user;
    const storeId = c.req.query("storeId") ?? c.req.query("store_id") ?? (user.role === "store_manager" ? user.storeIds[0] ?? null : null);
    if (!storeAllowed(user, storeId)) return jsonError(c, 403, "SCOPE_MISMATCH");
    const q = (c.req.query("q") ?? "").trim().toLowerCase();
    const page = Math.max(1, Number.parseInt(c.req.query("page") ?? "1", 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(c.req.query("limit") ?? "20", 10) || 20));
    const rawStatus = c.req.query("status") ?? null;
    if (rawStatus === "ghost") {
      return c.json({ total: 0, page, limit, items: [] });
    }
    const status =
      rawStatus === "resigned"
        ? "left"
        : rawStatus && rawStatus !== "all"
          ? rawStatus
          : null;
    const needsReview = c.req.query("needsReview") ?? null;
    if (needsReview === "1" || needsReview === "true") {
      return c.json({ total: 0, page, limit, items: [] });
    }
    const filters: string[] = ["1 = 1"];
    const values: unknown[] = [];
    if (storeId) {
      filters.push("s.primary_store_id = ?");
      values.push(storeId);
    }
    if (status) {
      filters.push("s.status = ?");
      values.push(status);
    }
    if (q) {
      filters.push("(lower(s.preferred_name) LIKE ? OR lower(s.staff_no) LIKE ? OR lower(COALESCE(s.phone_e164, '')) LIKE ?)");
      values.push(`%${q}%`, `%${q}%`, `%${q}%`);
    }
    const where = filters.join(" AND ");
    const total = await first<{ total: number }>(
      c,
      `SELECT COUNT(*) AS total FROM staff s WHERE ${where}`,
      ...values
    );
    const rows = await all<Row>(
      c,
      `SELECT s.id,
              s.staff_no AS code,
              s.preferred_name AS name,
              s.phone_e164 AS phone,
              s.primary_store_id AS store_id,
              st.display_name AS store_name,
              NULL AS title,
              s.status,
              s.joined_at AS hire_date,
              0 AS needs_review,
              'master' AS source
       FROM staff s
       LEFT JOIN stores st ON st.id = s.primary_store_id
       WHERE ${where}
       ORDER BY s.status, s.preferred_name
       LIMIT ? OFFSET ?`,
      ...values,
      limit,
      (page - 1) * limit
    );
    return c.json({
      total: Number(total?.total ?? 0),
      page,
      limit,
      items: rows.map((row) => ({
        id: row.id,
        code: row.code,
        name: row.name,
        phone: row.phone,
        store_id: row.store_id,
        title: row.title,
        status: row.status === "left" ? "resigned" : row.status,
        hire_date: row.hire_date,
        needs_review: 0,
        source: row.source
      }))
    });
  });

  app.get("/api/employees/:id", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "store_manager", "payroll_admin", "accountant", "staff"]);
    if (user instanceof Response) return user;
    const id = c.req.param("id");
    const row = await first<Row>(
      c,
      `SELECT s.id,
              s.staff_no AS code,
              s.preferred_name AS name,
              s.phone_e164 AS phone,
              s.primary_store_id AS store_id,
              st.display_name AS store_name,
              NULL AS title,
              s.status,
              s.joined_at AS hire_date,
              s.left_at AS termination_date,
              s.nationality,
              wp.pass_type AS work_pass,
              et.basic_salary_cents AS monthly_base_cents,
              0 AS commission_bp,
              wp.fixed_monthly_salary_cents AS levy_cents_monthly,
              0 AS needs_review,
              'master' AS source,
              CASE WHEN u.id IS NULL THEN 0 ELSE 1 END AS has_login,
              s.primary_store_id AS effective_store_id
       FROM staff s
       LEFT JOIN stores st ON st.id = s.primary_store_id
       LEFT JOIN staff_work_passes wp ON wp.staff_id = s.id AND wp.mom_status = 'active'
       LEFT JOIN staff_employment_terms et ON et.staff_id = s.id
         AND et.effective_from <= date('now')
         AND (et.effective_to IS NULL OR et.effective_to >= date('now'))
       LEFT JOIN users u ON u.staff_id = s.id AND u.status = 'active'
       WHERE s.id = ?
       ORDER BY et.effective_from DESC, wp.issued_at DESC
       LIMIT 1`,
      id
    );
    if (!row) return jsonError(c, 404, "NOT_FOUND");
    if (!storeAllowed(user, row.store_id as string | null)) return jsonError(c, 403, "SCOPE_MISMATCH");
    return c.json({
      ...row,
      status: row.status === "left" ? "resigned" : row.status
    });
  });

  app.post("/api/staff", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "payroll_admin"]);
    if (user instanceof Response) return user;
    const body = await readBody(c);
    const id = newId("staff");
    const row = await insertRow(c, "staff", {
      id,
      staff_no: str(body, "staff_no") ?? id,
      preferred_name: strDefault(body, "preferred_name", "New staff"),
      legal_name: str(body, "legal_name"),
      nationality: strDefault(body, "nationality", "SG"),
      residency_status: strDefault(body, "residency_status", "citizen"),
      phone_e164: str(body, "phone_e164"),
      primary_store_id: str(body, "primary_store_id") ?? user.storeIds[0] ?? null,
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
    const storeId = c.req.query("store_id") ?? user.storeIds[0] ?? null;
    if (!storeAllowed(user, storeId)) return jsonError(c, 403, "SCOPE_MISMATCH");
    const rows = await all<Row>(
      c,
      "SELECT * FROM attendance_days WHERE (? IS NULL OR store_id = ?) ORDER BY work_date DESC LIMIT 500",
      storeId,
      storeId
    );
    return c.json({ ok: true, attendance_days: rows });
  });

  app.post("/api/attendance/qr-ticket", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "store_manager", "cashier"]);
    if (user instanceof Response) return user;
    const body = await readBody(c);
    const storeId = str(body, "store_id") ?? user.storeIds[0] ?? null;
    if (!storeId) return jsonError(c, 422, "STORE_REQUIRED");
    if (!storeAllowed(user, storeId)) return jsonError(c, 403, "SCOPE_MISMATCH");

    const requestedPosId = strDefault(body, "pos_id", "pos_web");
    const requestedTerminalId =
      str(body, "terminal_id") ?? (requestedPosId.startsWith("posterm_") ? requestedPosId : null);
    let posId = requestedPosId;
    if (requestedTerminalId) {
      const terminal = await findPosTerminal(c, requestedTerminalId);
      if (!terminal) return jsonError(c, 404, "POS_TERMINAL_NOT_FOUND");
      if (terminal.store_id !== storeId) return jsonError(c, 403, "POS_TERMINAL_STORE_MISMATCH");
      if (terminal.trust_status !== "active") return jsonError(c, 403, "POS_TERMINAL_INACTIVE");
      if (!(await verifyPosTerminalSecret(terminal, str(body, "terminal_secret")))) {
        return jsonError(c, 403, "POS_TERMINAL_SECRET_INVALID");
      }
      posId = terminal.id;
      await patchRow(c, "pos_terminals", terminal.id, {
        last_heartbeat_at: nowIso(),
        last_public_ip: clientIp(c),
        last_native_snapshot_json: jsonText(objectValue(body, "native_snapshot") ?? {})
      });
    } else if (str(body, "terminal_secret")) {
      return jsonError(c, 422, "TERMINAL_ID_REQUIRED");
    }

    const ttl = Math.max(15, Math.min(300, int(body, "ttl_seconds", 60)));
    const rawTicket = `att_${randomHex(32)}`;
    const expiresAt = new Date(Date.now() + ttl * 1000).toISOString();
    const id = newId("attqr");
    await insertRow(c, "attendance_qr_tickets", {
      id,
      store_id: storeId,
      pos_id: posId,
      ticket_hash: await sha256Hex(rawTicket),
      issued_by_user_id: user.id,
      expires_at: expiresAt,
      created_at: nowIso()
    });

    const locale = strDefault(body, "locale", "zh-CN");
    const publicBase = (c.env.PUBLIC_BASE_URL || "https://salonosg.com").replace(/\/+$/, "");
    const webUrl = `${publicBase}/${encodeURIComponent(locale)}/m/clock?ticket=${encodeURIComponent(rawTicket)}`;
    const deepLink = `salonos://clock?ticket=${encodeURIComponent(rawTicket)}`;
    await audit(c, {
      action: "attendance.qr_ticket.create",
      subjectType: "attendance_qr_ticket",
      subjectId: id,
      storeId,
      newJson: { pos_id: posId, expires_at: expiresAt }
    });

    return c.json(
      {
        ok: true,
        qr_ticket: {
          id,
          expires_at: expiresAt,
          ttl_seconds: ttl
        },
        qr_payload: webUrl,
        web_url: webUrl,
        deep_link: deepLink
      },
      201
    );
  });

  app.get("/api/attendance/anomalies", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "store_manager", "payroll_admin"]);
    if (user instanceof Response) return user;
    const storeId = c.req.query("store_id") ?? user.storeIds[0] ?? null;
    if (!storeAllowed(user, storeId)) return jsonError(c, 403, "SCOPE_MISMATCH");
    const openOnly = c.req.query("open") !== "0";
    const rows = await all<Row>(
      c,
      `SELECT a.*,
              s.preferred_name AS staff_name,
              st.display_name AS store_name,
              l.event_type,
              l.event_at,
              l.confidence_score,
              l.client_ip,
              l.gps_accuracy_m,
              l.device_id,
              l.user_agent
       FROM attendance_anomalies a
       LEFT JOIN staff s ON s.id = a.staff_id
       LEFT JOIN stores st ON st.id = a.store_id
       LEFT JOIN attendance_logs l ON l.id = a.attendance_log_id
       WHERE (? IS NULL OR a.store_id = ?)
         AND (? = 0 OR a.resolved_at IS NULL)
       ORDER BY
         CASE a.severity WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END,
         a.created_at DESC
       LIMIT 500`,
      storeId,
      storeId,
      openOnly ? 1 : 0
    );
    return c.json({ ok: true, anomalies: rows });
  });

  app.patch("/api/attendance/anomalies/:id", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "store_manager", "payroll_admin"]);
    if (user instanceof Response) return user;
    const id = c.req.param("id");
    const existing = await first<Row>(c, "SELECT * FROM attendance_anomalies WHERE id = ?", id);
    if (!existing) return jsonError(c, 404, "NOT_FOUND");
    if (!storeAllowed(user, existing.store_id as string)) return jsonError(c, 403, "SCOPE_MISMATCH");
    const body = await readBody(c);
    const note = str(body, "resolution_note") ?? str(body, "note") ?? "reviewed";
    await c.env.DB.prepare(
      `UPDATE attendance_anomalies
       SET resolved_at = ?, resolved_by = ?, resolution_note = ?
       WHERE id = ?`
    )
      .bind(existing.resolved_at ?? nowIso(), existing.resolved_by ?? user.id, note, id)
      .run();
    const updated = await first<Row>(c, "SELECT * FROM attendance_anomalies WHERE id = ?", id);
    await audit(c, {
      action: "attendance.anomaly.resolve",
      subjectType: "attendance_anomaly",
      subjectId: id,
      storeId: existing.store_id as string,
      oldJson: existing,
      newJson: updated
    });
    return c.json({ ok: true, anomaly: updated });
  });

  app.post("/api/mobile/clock", async (c) => {
    const user = await guard(c, ALL_ROLES);
    if (user instanceof Response) return user;
    const body = await readBody(c);
    const linkedStaff = await first<{ staff_id: string | null }>(c, "SELECT staff_id FROM users WHERE id = ?", user.id);
    const staffId = linkedStaff?.staff_id ?? null;
    const requestedStaffId = str(body, "staff_id");
    if (!staffId) return jsonError(c, 403, "STAFF_SESSION_REQUIRED");
    if (requestedStaffId && requestedStaffId !== staffId) return jsonError(c, 403, "STAFF_IMPERSONATION_FORBIDDEN");
    const rawTicket = ticketFromClockBody(body);
    if (!rawTicket) return jsonError(c, 422, "CLOCK_TICKET_REQUIRED");
    const ticket = await first<ClockTicketRow>(
      c,
      "SELECT id, store_id, pos_id, expires_at, consumed_at FROM attendance_qr_tickets WHERE ticket_hash = ?",
      await sha256Hex(rawTicket)
    );
    if (!ticket || ticket.consumed_at || ticket.expires_at <= nowIso()) {
      return jsonError(c, 403, "CLOCK_TICKET_INVALID");
    }

    const storeId = ticket.store_id;
    const eventType = normalizeClockEventType(body);
    if (!["clock_in", "clock_out", "break_start", "break_end"].includes(eventType)) {
      return jsonError(c, 422, "INVALID_EVENT_TYPE");
    }
    if (!staffId || !storeId || !storeAllowed(user, storeId)) return jsonError(c, 403, "SCOPE_MISMATCH");
    const eventAt = str(body, "event_at") ?? nowIso();
    const gps = objectValue(body, "gps");
    const lat = numberValue(body["lat"]) ?? numberValue(gps?.lat);
    const lng = numberValue(body["lng"]) ?? numberValue(gps?.lng);
    const gpsAccuracy = numberValue(body["gps_accuracy_m"]) ?? numberValue(gps?.accuracy);
    const deviceFingerprint =
      str(body, "device_fingerprint") ?? str(body, "deviceFp") ?? str(body, "device_id");
    const deviceInfo = objectValue(body, "device_info") ?? objectValue(body, "deviceInfo");
    const ip = clientIp(c);
    const scored = await scoreClockAttempt(c, {
      staffId,
      deviceFingerprint,
      deviceInfo,
      gps: { lat, lng, accuracy: gpsAccuracy },
      ip
    });
    const logId = newId("attlog");
    const log = await insertRow(c, "attendance_logs", {
      id: logId,
      staff_id: staffId,
      store_id: storeId,
      event_type: eventType,
      event_at: eventAt,
      source: "mobile",
      device_id: deviceFingerprint,
      lat,
      lng,
      photo_key: str(body, "photo_key"),
      qr_ticket_id: ticket.id,
      pos_id: ticket.pos_id,
      device_info_json: jsonText(deviceInfo),
      gps_accuracy_m: gpsAccuracy,
      client_ip: ip,
      user_agent: c.req.header("user-agent") ?? null,
      confidence_score: scored.confidence,
      anomaly_flags_json: jsonText(scored.anomalies.map((a) => ({
        type: a.type,
        severity: a.severity,
        score_delta: a.scoreDelta
      }))),
      created_at: nowIso()
    });
    await c.env.DB.prepare(
      `UPDATE attendance_qr_tickets
       SET consumed_at = ?, consumed_by_staff_id = ?, consumed_log_id = ?
       WHERE id = ? AND consumed_at IS NULL`
    )
      .bind(nowIso(), staffId, logId, ticket.id)
      .run();
    await insertAttendanceAnomalies(c, {
      attendanceLogId: logId,
      staffId,
      storeId,
      anomalies: scored.anomalies
    });
    await rebuildAttendanceDay(c, staffId, storeId, eventAt.slice(0, 10));
    await audit(c, { action: "attendance.clock", subjectType: "staff", subjectId: staffId, storeId, newJson: log });
    return c.json({
      ok: true,
      flagged: scored.anomalies.length > 0,
      confidence: scored.confidence,
      anomaly_count: scored.anomalies.length,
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
  const shift = await first<{
    id: string;
    store_id: string;
    start_at: string;
    end_at: string;
    break_minutes: number;
    status: string;
  }>(
    c,
    `SELECT id, store_id, start_at, end_at, break_minutes, status
     FROM staff_shifts
     WHERE staff_id = ? AND shift_date = ? AND status = 'published'
     ORDER BY start_at ASC LIMIT 1`,
    staffId,
    date
  );
  const firstIn = logs.find((log) => log.event_type === "clock_in")?.event_at ?? null;
  const lastOut = [...logs].reverse().find((log) => log.event_type === "clock_out")?.event_at ?? null;
  let actualBreakMinutes = 0;
  const breakStarts = logs.filter((log) => log.event_type === "break_start");
  const breakEnds = logs.filter((log) => log.event_type === "break_end");
  for (let i = 0; i < Math.min(breakStarts.length, breakEnds.length); i += 1) {
    actualBreakMinutes += minutesBetween(breakStarts[i]?.event_at, breakEnds[i]?.event_at);
  }
  const scheduledBreak = Number(shift?.break_minutes ?? 0);
  const breakMinutes = actualBreakMinutes > 0 ? actualBreakMinutes : scheduledBreak;
  const scheduledMinutes = shift
    ? Math.max(0, minutesBetween(shift.start_at, shift.end_at) - scheduledBreak)
    : 0;
  const grossWorked = firstIn && lastOut ? minutesBetween(firstIn, lastOut) : 0;
  const worked = firstIn && lastOut ? Math.max(0, grossWorked - breakMinutes) : 0;
  const lateMinutes =
    shift && firstIn
      ? Math.max(0, minutesBetween(shift.start_at, firstIn) - ATTENDANCE_POLICY.lateGraceMinutes)
      : 0;
  const earlyLeaveMinutes =
    shift && lastOut
      ? Math.max(0, minutesBetween(lastOut, shift.end_at) - ATTENDANCE_POLICY.earlyLeaveGraceMinutes)
      : 0;
  const otMinutes =
    shift && firstIn && lastOut
      ? Math.max(0, worked - scheduledMinutes - ATTENDANCE_POLICY.otGraceMinutes)
      : 0;
  const unpaidLeave = await first<{ total: number }>(
    c,
    `SELECT COALESCE(SUM(minutes), 0) AS total
     FROM leave_requests
     WHERE staff_id = ? AND status = 'approved' AND leave_type = 'unpaid'
       AND date(start_at) <= date(?) AND date(end_at) >= date(?)`,
    staffId,
    date,
    date
  );
  const absenceMinutes = shift && logs.length === 0 ? scheduledMinutes : 0;
  const unpaidMinutes = Number(unpaidLeave?.total ?? 0) + absenceMinutes;
  const existing = await first<{ id: string; status: string }>(
    c,
    "SELECT id, status FROM attendance_days WHERE staff_id = ? AND work_date = ?",
    staffId,
    date
  );
  if (existing?.status === "locked") return;
  const status =
    existing?.status === "approved"
      ? "approved"
      : firstIn && lastOut
        ? "complete"
        : "incomplete";
  const row = {
    staff_id: staffId,
    store_id: shift?.store_id ?? storeId,
    work_date: date,
    shift_id: shift?.id ?? null,
    first_clock_in_at: firstIn,
    last_clock_out_at: lastOut,
    scheduled_minutes: scheduledMinutes,
    worked_minutes: worked,
    break_minutes: breakMinutes,
    late_minutes: lateMinutes,
    early_leave_minutes: earlyLeaveMinutes,
    ot_minutes: otMinutes,
    unpaid_minutes: unpaidMinutes,
    status,
    calc_json: jsonText({
      rebuilt_at: nowIso(),
      logs: logs.length,
      shift_id: shift?.id ?? null,
      policy: ATTENDANCE_POLICY,
      gross_worked_minutes: grossWorked,
      actual_break_minutes: actualBreakMinutes,
      absence_minutes: absenceMinutes,
      unpaid_leave_minutes: Number(unpaidLeave?.total ?? 0)
    }),
    updated_at: nowIso()
  };
  if (existing) {
    await patchRow(c, "attendance_days", existing.id, row);
  } else {
    await insertRow(c, "attendance_days", {
      id: newId("attday"),
      created_at: nowIso(),
      ...row
    });
  }
}

async function buildAttendancePayrollSummary(
  c: Ctx,
  staffId: string,
  run: { period_start: string; period_end: string },
  term: {
    pay_type: string;
    basic_salary_cents: number;
    hourly_rate_cents: number;
    daily_rate_cents: number;
    ot_multiplier_bps: number;
  } | null
): Promise<AttendancePayrollSummary> {
  const shifts = await all<{
    id: string;
    shift_date: string;
    start_at: string;
    end_at: string;
    break_minutes: number;
  }>(
    c,
    `SELECT id, shift_date, start_at, end_at, break_minutes
     FROM staff_shifts
     WHERE staff_id = ? AND status = 'published'
       AND shift_date BETWEEN ? AND ?
     ORDER BY shift_date`,
    staffId,
    run.period_start,
    run.period_end
  );
  const days = await all<{
    work_date: string;
    scheduled_minutes: number;
    worked_minutes: number;
    late_minutes: number;
    early_leave_minutes: number;
    ot_minutes: number;
    unpaid_minutes: number;
    status: string;
  }>(
    c,
    `SELECT work_date, scheduled_minutes, worked_minutes, late_minutes,
            early_leave_minutes, ot_minutes, unpaid_minutes, status
     FROM attendance_days
     WHERE staff_id = ? AND work_date BETWEEN ? AND ?`,
    staffId,
    run.period_start,
    run.period_end
  );
  const dayByDate = new Map(days.map((day) => [day.work_date, day]));
  const shiftDates = new Set(shifts.map((shift) => shift.shift_date));

  let scheduledMinutes = 0;
  let workedMinutes = 0;
  let lateMinutes = 0;
  let earlyLeaveMinutes = 0;
  let otMinutes = 0;
  let unpaidMinutes = 0;
  let scheduledDays = 0;
  let workedDays = 0;
  let absentDays = 0;
  let incompleteDays = 0;

  for (const shift of shifts) {
    const scheduled = Math.max(0, minutesBetween(shift.start_at, shift.end_at) - Number(shift.break_minutes ?? 0));
    const day = dayByDate.get(shift.shift_date);
    scheduledDays += 1;
    scheduledMinutes += Number(day?.scheduled_minutes ?? scheduled);
    if (!day) {
      absentDays += 1;
      unpaidMinutes += scheduled;
      continue;
    }
    workedMinutes += Number(day.worked_minutes ?? 0);
    lateMinutes += Number(day.late_minutes ?? 0);
    earlyLeaveMinutes += Number(day.early_leave_minutes ?? 0);
    otMinutes += Number(day.ot_minutes ?? 0);
    unpaidMinutes += Number(day.unpaid_minutes ?? 0);
    if (Number(day.worked_minutes ?? 0) > 0) workedDays += 1;
    if (day.status === "incomplete") incompleteDays += 1;
  }

  for (const day of days) {
    if (shiftDates.has(day.work_date)) continue;
    scheduledMinutes += Number(day.scheduled_minutes ?? 0);
    workedMinutes += Number(day.worked_minutes ?? 0);
    lateMinutes += Number(day.late_minutes ?? 0);
    earlyLeaveMinutes += Number(day.early_leave_minutes ?? 0);
    otMinutes += Number(day.ot_minutes ?? 0);
    unpaidMinutes += Number(day.unpaid_minutes ?? 0);
    if (Number(day.worked_minutes ?? 0) > 0) workedDays += 1;
    if (day.status === "incomplete") incompleteDays += 1;
  }

  const anomalyCounts = await first<{ open_count: number; reviewed_count: number }>(
    c,
    `SELECT
       SUM(CASE WHEN resolved_at IS NULL THEN 1 ELSE 0 END) AS open_count,
       SUM(CASE WHEN resolved_at IS NOT NULL THEN 1 ELSE 0 END) AS reviewed_count
     FROM attendance_anomalies
     WHERE staff_id = ? AND date(created_at) BETWEEN date(?) AND date(?)`,
    staffId,
    run.period_start,
    run.period_end
  );

  const payType = term?.pay_type ?? "monthly";
  const basic = Number(term?.basic_salary_cents ?? 0);
  const hourlyRate = Number(term?.hourly_rate_cents ?? 0);
  const dailyRate = Number(term?.daily_rate_cents ?? 0);
  const otMultiplier = Number(term?.ot_multiplier_bps ?? 15000);
  const lateDeduction = Math.min(
    ATTENDANCE_POLICY.lateDeductionCapCents,
    lateMinutes * ATTENDANCE_POLICY.lateDeductionCentsPerMinute
  );
  const prorateBase = scheduledMinutes > 0 ? basic / scheduledMinutes : 0;
  const unpaidDeduction = Math.round(prorateBase * unpaidMinutes);
  const earlyLeaveDeduction = Math.round(prorateBase * earlyLeaveMinutes);

  const hourlyPay = payType === "hourly" ? centsFromMinutes(workedMinutes, hourlyRate) : 0;
  const dailyPay = payType === "daily" ? workedDays * dailyRate : 0;
  const basicPay = payType === "monthly" ? basic : dailyPay;
  const otPay = centsFromMinutes(otMinutes, hourlyRate || Math.round(basic / 22 / 8), otMultiplier);
  const deduction = payType === "monthly" ? lateDeduction + unpaidDeduction + earlyLeaveDeduction : 0;

  return {
    basicPayCents: basicPay,
    hourlyPayCents: hourlyPay,
    otPayCents: otPay,
    deductionCents: deduction,
    summary: {
      scheduled_days: scheduledDays,
      worked_days: workedDays,
      absent_days: absentDays,
      scheduled_minutes: scheduledMinutes,
      worked_minutes: workedMinutes,
      late_minutes: lateMinutes,
      early_leave_minutes: earlyLeaveMinutes,
      ot_minutes: otMinutes,
      unpaid_minutes: unpaidMinutes,
      late_deduction_cents: payType === "monthly" ? lateDeduction : 0,
      early_leave_deduction_cents: payType === "monthly" ? earlyLeaveDeduction : 0,
      unpaid_deduction_cents: payType === "monthly" ? unpaidDeduction : 0,
      deduction_cents: deduction,
      incomplete_days: incompleteDays,
      open_anomaly_count: Number(anomalyCounts?.open_count ?? 0),
      reviewed_anomaly_count: Number(anomalyCounts?.reviewed_count ?? 0),
      policy_version: "sg-salon-attendance-2026-04-28"
    }
  };
}

async function ensurePayrollRuleVersion(
  c: Ctx,
  id: string,
  ruleType: "cpf" | "sdl",
  name: string
): Promise<void> {
  await c.env.DB.prepare(
    `INSERT OR IGNORE INTO payroll_rule_versions (
       id, country, rule_type, name, version, effective_from, rules_json, created_at, updated_at
     ) VALUES (?, 'SG', ?, ?, ?, '1900-01-01', '{}', ?, ?)`
  )
    .bind(id, ruleType, name, id, nowIso(), nowIso())
    .run();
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
      if (status === "locked") {
        const run = await first<{ period_start: string; period_end: string; store_id: string | null }>(
          c,
          "SELECT period_start, period_end, store_id FROM payroll_runs WHERE id = ?",
          id
        );
        if (!run) return jsonError(c, 404, "NOT_FOUND");
        const blockers = await first<{ incomplete_days: number; open_anomalies: number }>(
          c,
          `SELECT
             (SELECT COUNT(*) FROM attendance_days
              WHERE work_date BETWEEN ? AND ?
                AND (? IS NULL OR store_id = ?)
                AND status = 'incomplete') AS incomplete_days,
             (SELECT COUNT(*) FROM attendance_anomalies
              WHERE date(created_at) BETWEEN date(?) AND date(?)
                AND (? IS NULL OR store_id = ?)
                AND resolved_at IS NULL) AS open_anomalies`,
          run.period_start,
          run.period_end,
          run.store_id,
          run.store_id,
          run.period_start,
          run.period_end,
          run.store_id,
          run.store_id
        );
        if (Number(blockers?.incomplete_days ?? 0) > 0 || Number(blockers?.open_anomalies ?? 0) > 0) {
          return jsonError(c, 409, "PAYROLL_ATTENDANCE_REVIEW_REQUIRED", {
            incomplete_days: Number(blockers?.incomplete_days ?? 0),
            open_anomalies: Number(blockers?.open_anomalies ?? 0)
          });
        }
        patch.locked_at = nowIso();
      }
      if (status === "paid") patch.paid_at = nowIso();
      await patchRow(c, "payroll_runs", id, patch);
      if (status === "locked") {
        await c.env.DB.prepare("UPDATE payroll_items SET status = 'locked', updated_at = ? WHERE payroll_run_id = ?")
          .bind(nowIso(), id)
          .run();
        const run = await first<{ period_start: string; period_end: string; store_id: string | null }>(
          c,
          "SELECT period_start, period_end, store_id FROM payroll_runs WHERE id = ?",
          id
        );
        if (run) {
          await c.env.DB.prepare(
            `UPDATE attendance_days
             SET status = 'locked', locked_by_payroll_run_id = ?, updated_at = ?
             WHERE work_date BETWEEN ? AND ? AND (? IS NULL OR store_id = ?)`
          )
            .bind(id, nowIso(), run.period_start, run.period_end, run.store_id, run.store_id)
            .run();
          await c.env.DB.prepare(
            `UPDATE commission_entries
             SET status = 'payrolled', payroll_run_id = ?, updated_at = ?
             WHERE business_date BETWEEN ? AND ?
               AND (? IS NULL OR store_id = ?)
               AND status IN ('draft', 'approved')`
          )
            .bind(id, nowIso(), run.period_start, run.period_end, run.store_id, run.store_id)
            .run();
        }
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
  await ensurePayrollRuleVersion(c, "manual_current_cpf", "cpf", "Manual current CPF");
  await ensurePayrollRuleVersion(c, "manual_current_sdl", "sdl", "Manual current SDL");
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
      pay_type: string;
      basic_salary_cents: number;
      hourly_rate_cents: number;
      daily_rate_cents: number;
      ot_multiplier_bps: number;
      cpf_status: string;
      sdl_exempt: number;
      staff_cost_rule_id: string | null;
      quota_generated_units_bps: number | null;
      quota_consumed_units_bps: number | null;
    }>(
      c,
      `SELECT pay_type, basic_salary_cents, hourly_rate_cents, daily_rate_cents,
              ot_multiplier_bps, cpf_status, sdl_exempt,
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
    const attendancePay = await buildAttendancePayrollSummary(c, staff.id, run, term);
    const commission = await first<{ total: number }>(
      c,
      `SELECT COALESCE(SUM(commission_cents), 0) AS total
       FROM commission_entries
       WHERE staff_id = ? AND business_date BETWEEN ? AND ? AND status IN ('draft', 'approved')`,
      staff.id,
      run.period_start,
      run.period_end
    );
    const comm = Number(commission?.total ?? 0);
    const gross = Math.max(
      0,
      attendancePay.basicPayCents +
        attendancePay.hourlyPayCents +
        attendancePay.otPayCents +
        comm -
        attendancePay.deductionCents
    );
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
      basic_pay_cents: attendancePay.basicPayCents,
      hourly_pay_cents: attendancePay.hourlyPayCents,
      ot_pay_cents: attendancePay.otPayCents,
      commission_cents: comm,
      allowance_cents: 0,
      bonus_cents: 0,
      deduction_cents: attendancePay.deductionCents,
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
      attendance_summary_json: jsonText(attendancePay.summary),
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
  app.get("/api/reports/staff/performance", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "store_manager", "payroll_admin", "accountant"]);
    if (user instanceof Response) return user;
    const range = reportDateRange(c);
    if (range instanceof Response) return range;
    const storeId = reportStoreId(c, user);
    if (!storeAllowed(user, storeId)) return jsonError(c, 403, "SCOPE_MISMATCH");
    const rows = await all<{
      staff_id: string;
      staff_name: string;
      store_id: string | null;
      store_name: string | null;
      revenue_cents: number;
      order_count: number;
      commission_cents: number;
    }>(
      c,
      `SELECT s.id AS staff_id,
              s.preferred_name AS staff_name,
              s.primary_store_id AS store_id,
              st.display_name AS store_name,
              COALESCE(perf.revenue_cents, 0) AS revenue_cents,
              COALESCE(perf.order_count, 0) AS order_count,
              COALESCE(comm.commission_cents, 0) AS commission_cents
       FROM staff s
       LEFT JOIN stores st ON st.id = s.primary_store_id
       LEFT JOIN (
         SELECT oi.staff_id,
                COALESCE(SUM(oi.net_cents), 0) AS revenue_cents,
                COUNT(DISTINCT o.id) AS order_count
         FROM order_items oi
         JOIN orders o ON o.id = oi.order_id
         WHERE oi.staff_id IS NOT NULL
           AND oi.status = 'active'
           AND o.status NOT IN ('voided', 'refunded')
           AND o.business_date BETWEEN ? AND ?
           AND (? IS NULL OR o.store_id = ?)
         GROUP BY oi.staff_id
       ) perf ON perf.staff_id = s.id
       LEFT JOIN (
         SELECT staff_id, COALESCE(SUM(commission_cents), 0) AS commission_cents
         FROM commission_entries
         WHERE status != 'voided'
           AND business_date BETWEEN ? AND ?
           AND (? IS NULL OR store_id = ?)
         GROUP BY staff_id
       ) comm ON comm.staff_id = s.id
       WHERE s.status = 'active'
         AND (? IS NULL OR s.primary_store_id = ? OR perf.staff_id IS NOT NULL OR comm.staff_id IS NOT NULL)
       ORDER BY revenue_cents DESC, s.preferred_name`,
      range.from,
      range.to,
      storeId,
      storeId,
      range.from,
      range.to,
      storeId,
      storeId,
      storeId,
      storeId
    );
    return c.json({
      from: range.from,
      to: range.to,
      store_id: storeId,
      rows: rows.map((row, index) => {
        const revenue = Number(row.revenue_cents ?? 0);
        const orders = Number(row.order_count ?? 0);
        return {
          staff_id: row.staff_id,
          staff_name: row.staff_name,
          store_id: row.store_id,
          store_name: row.store_name,
          title: null,
          revenue_cents: String(revenue),
          order_count: orders,
          avg_ticket_cents: String(orders > 0 ? Math.round(revenue / orders) : 0),
          commission_cents: String(Number(row.commission_cents ?? 0)),
          rank: index + 1
        };
      })
    });
  });
  app.get("/api/reports/staff/commission", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "store_manager", "payroll_admin", "accountant"]);
    if (user instanceof Response) return user;
    const range = reportDateRange(c);
    if (range instanceof Response) return range;
    const storeId = reportStoreId(c, user);
    if (!storeAllowed(user, storeId)) return jsonError(c, 403, "SCOPE_MISMATCH");
    const employeeId = c.req.query("employeeId") ?? c.req.query("staff_id") ?? null;
    const rows = await all<{
      staff_id: string;
      staff_name: string;
      store_id: string | null;
      store_name: string | null;
      revenue_cents: number;
      commission_cents: number;
    }>(
      c,
      `SELECT s.id AS staff_id,
              s.preferred_name AS staff_name,
              s.primary_store_id AS store_id,
              st.display_name AS store_name,
              COALESCE(rev.revenue_cents, 0) AS revenue_cents,
              COALESCE(comm.commission_cents, 0) AS commission_cents
       FROM staff s
       LEFT JOIN stores st ON st.id = s.primary_store_id
       LEFT JOIN (
         SELECT oi.staff_id, COALESCE(SUM(oi.net_cents), 0) AS revenue_cents
         FROM order_items oi
         JOIN orders o ON o.id = oi.order_id
         WHERE oi.staff_id IS NOT NULL
           AND oi.status = 'active'
           AND o.status NOT IN ('voided', 'refunded')
           AND o.business_date BETWEEN ? AND ?
           AND (? IS NULL OR o.store_id = ?)
         GROUP BY oi.staff_id
       ) rev ON rev.staff_id = s.id
       LEFT JOIN (
         SELECT staff_id, COALESCE(SUM(commission_cents), 0) AS commission_cents
         FROM commission_entries
         WHERE status != 'voided'
           AND business_date BETWEEN ? AND ?
           AND (? IS NULL OR store_id = ?)
         GROUP BY staff_id
       ) comm ON comm.staff_id = s.id
       WHERE s.status = 'active'
         AND (? IS NULL OR s.id = ?)
         AND (? IS NULL OR s.primary_store_id = ? OR rev.staff_id IS NOT NULL OR comm.staff_id IS NOT NULL)
       ORDER BY commission_cents DESC, s.preferred_name`,
      range.from,
      range.to,
      storeId,
      storeId,
      range.from,
      range.to,
      storeId,
      storeId,
      employeeId,
      employeeId,
      storeId,
      storeId
    );
    return c.json({
      from: range.from,
      to: range.to,
      store_id: storeId,
      rows: rows.map((row) => {
        const revenue = Number(row.revenue_cents ?? 0);
        const commission = Number(row.commission_cents ?? 0);
        return {
          staff_id: row.staff_id,
          staff_name: row.staff_name,
          store_id: row.store_id,
          store_name: row.store_name,
          title: null,
          commission_rate_pct: revenue > 0 ? Math.round((commission / revenue) * 10000) / 100 : 0,
          revenue_cents: String(revenue),
          commission_cents: String(commission)
        };
      })
    });
  });
  app.get("/api/reports/staff/attendance", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "store_manager", "payroll_admin", "accountant"]);
    if (user instanceof Response) return user;
    const range = reportDateRange(c);
    if (range instanceof Response) return range;
    const storeId = reportStoreId(c, user);
    if (!storeAllowed(user, storeId)) return jsonError(c, 403, "SCOPE_MISMATCH");
    const source = await first<{ count: number }>(
      c,
      `SELECT COUNT(*) AS count
       FROM attendance_days
       WHERE work_date BETWEEN ? AND ? AND (? IS NULL OR store_id = ?)`,
      range.from,
      range.to,
      storeId,
      storeId
    );
    const rows = await all<{
      staff_id: string;
      staff_name: string;
      store_id: string | null;
      store_name: string | null;
      present_days: number;
      late_days: number;
      absent_days: number;
      late_minutes_total: number;
      deduction_cents: number;
    }>(
      c,
      `SELECT s.id AS staff_id,
              s.preferred_name AS staff_name,
              s.primary_store_id AS store_id,
              st.display_name AS store_name,
              COALESCE(att.present_days, 0) AS present_days,
              COALESCE(att.late_days, 0) AS late_days,
              0 AS absent_days,
              COALESCE(att.late_minutes_total, 0) AS late_minutes_total,
              COALESCE(att.late_minutes_total, 0) * 100 AS deduction_cents
       FROM staff s
       LEFT JOIN stores st ON st.id = s.primary_store_id
       LEFT JOIN (
         SELECT staff_id,
                COUNT(CASE WHEN first_clock_in_at IS NOT NULL THEN 1 END) AS present_days,
                COUNT(CASE WHEN late_minutes > 0 THEN 1 END) AS late_days,
                COALESCE(SUM(late_minutes), 0) AS late_minutes_total
         FROM attendance_days
         WHERE work_date BETWEEN ? AND ?
           AND (? IS NULL OR store_id = ?)
         GROUP BY staff_id
       ) att ON att.staff_id = s.id
       WHERE s.status = 'active'
         AND (? IS NULL OR s.primary_store_id = ? OR att.staff_id IS NOT NULL)
       ORDER BY late_minutes_total DESC, s.preferred_name`,
      range.from,
      range.to,
      storeId,
      storeId,
      storeId,
      storeId
    );
    return c.json({
      from: range.from,
      to: range.to,
      store_id: storeId,
      rows: rows.map((row) => ({
        staff_id: row.staff_id,
        staff_name: row.staff_name,
        store_id: row.store_id,
        store_name: row.store_name,
        title: null,
        present_days: Number(row.present_days ?? 0),
        late_days: Number(row.late_days ?? 0),
        absent_days: Number(row.absent_days ?? 0),
        late_minutes_total: Number(row.late_minutes_total ?? 0),
        deduction_cents: Number(row.deduction_cents ?? 0)
      })),
      empty_source: Number(source?.count ?? 0) === 0
    });
  });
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
    const user = await guard(c, ["owner", "area_manager", "store_manager", "cashier", "accountant"]);
    if (user instanceof Response) return user;
    const stores = (await all<Row>(c, "SELECT * FROM stores ORDER BY display_name")).filter((store) =>
      storeAllowed(user, store.id as string | null)
    );
    const entityIds = new Set(stores.map((store) => store.entity_id).filter(Boolean));
    const entities = (await all<Row>(c, "SELECT * FROM entities ORDER BY legal_name")).filter((entity) =>
      user.role === "owner" || user.storeIds.length === 0 || entityIds.has(entity.id)
    );
    return c.json({
      ok: true,
      entities,
      stores,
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
    const password = str(body, "password") ?? "000000";
    const row = await insertRow(c, "users", {
      id,
      login_name: str(body, "login_name"),
      display_name: strDefault(body, "display_name", str(body, "login_name") ?? "User"),
      phone_e164: str(body, "phone_e164"),
      email: str(body, "email"),
      password_hash: await hashPassword(password),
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
    return c.json({ ok: true, user: row }, 201);
  });
  app.patch("/api/users/:id", async (c) => createOrUpdateSimple(c, "users", "auth.role_changed", "user", ["owner"], c.req.param("id")));
  app.post("/api/users/:id/reset-password", async (c) => {
    const user = await guard(c, ["owner"]);
    if (user instanceof Response) return user;
    await patchRow(c, "users", c.req.param("id"), { password_hash: await hashPassword("000000"), password_changed_at: null });
    await audit(c, { action: "auth.password_reset", subjectType: "user", subjectId: c.req.param("id") });
    return c.json({ ok: true, temporary_password_notice: "Reset to 000000; user must change on next login." });
  });

  app.get("/api/catalog", async (c) => {
    const user = await guard(c, ["owner", "area_manager", "store_manager", "cashier"]);
    if (user instanceof Response) return user;
    return c.json({
      ok: true,
      service_categories: await all<Row>(c, "SELECT * FROM service_categories ORDER BY sort_order, name"),
      services: await all<Row>(
        c,
        `SELECT s.*, sc.name AS category_name
         FROM services s
         LEFT JOIN service_categories sc ON sc.id = s.category_id
         ORDER BY s.name`
      ),
      products: await all<Row>(c, "SELECT * FROM products ORDER BY name"),
      payment_methods: await all<Row>(
        c,
        "SELECT * FROM payment_methods WHERE is_active = 1 ORDER BY sort_order, name"
      )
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
  const range = reportDateRange(c);
  if (range instanceof Response) return range;
  const storeId = reportStoreId(c, user);
  if (!storeAllowed(user, storeId)) return jsonError(c, 403, "SCOPE_MISMATCH");
  const groupBy = (c.req.query("groupBy") ?? (kind === "daily" ? "day" : "day")) as string;
  const kindFilter = c.req.query("kind") ?? null;
  const orderFilters = [
    "o.status != 'voided'",
    "o.business_date BETWEEN ? AND ?",
    "(? IS NULL OR o.store_id = ?)"
  ];
  const orderValues: unknown[] = [range.from, range.to, storeId, storeId];
  if (kindFilter === "refund") {
    orderFilters.push("o.status = 'refunded'");
  } else if (kindFilter === "topup") {
    orderFilters.push("EXISTS (SELECT 1 FROM order_items oi WHERE oi.order_id = o.id AND oi.item_type = 'card_topup')");
  } else if (kindFilter === "open_card") {
    orderFilters.push("EXISTS (SELECT 1 FROM order_items oi WHERE oi.order_id = o.id AND oi.item_type = 'card_sale')");
  } else if (kindFilter === "package_sale") {
    orderFilters.push("EXISTS (SELECT 1 FROM order_items oi WHERE oi.order_id = o.id AND oi.item_type = 'package')");
  } else if (kindFilter === "consume") {
    orderFilters.push("EXISTS (SELECT 1 FROM order_items oi WHERE oi.order_id = o.id AND oi.item_type IN ('service', 'product', 'manual'))");
  }
  const orderWhere = orderFilters.join(" AND ");

  if (groupBy === "month") {
    const rows = await all<Row>(
      c,
      `SELECT substr(o.business_date, 1, 7) AS period,
              COALESCE(SUM(o.subtotal_cents), 0) AS gross_cents,
              COALESCE(SUM(o.total_cents), 0) AS net_cents,
              COALESCE(SUM(CASE WHEN o.status = 'refunded' THEN o.total_cents ELSE 0 END), 0) AS refund_cents,
              COALESCE(SUM(o.gst_cents), 0) AS gst_cents,
              COUNT(*) AS txn_count,
              COUNT(CASE WHEN o.status = 'refunded' THEN 1 END) AS refund_count
       FROM orders o
       WHERE ${orderWhere}
       GROUP BY period
       ORDER BY period`,
      ...orderValues
    );
    return c.json({ from: range.from, to: range.to, groupBy, rows: rows.map(revenueRowStrings) });
  }

  if (groupBy === "store") {
    const rows = await all<Row>(
      c,
      `SELECT o.store_id,
              st.display_name AS store_name,
              COALESCE(SUM(o.subtotal_cents), 0) AS gross_cents,
              COALESCE(SUM(o.total_cents), 0) AS net_cents,
              COALESCE(SUM(CASE WHEN o.status = 'refunded' THEN o.total_cents ELSE 0 END), 0) AS refund_cents,
              COALESCE(SUM(o.gst_cents), 0) AS gst_cents,
              COUNT(*) AS txn_count,
              COUNT(CASE WHEN o.status = 'refunded' THEN 1 END) AS refund_count,
              COALESCE(SUM(CASE WHEN EXISTS (SELECT 1 FROM order_items oi WHERE oi.order_id = o.id AND oi.item_type IN ('service', 'product', 'manual')) THEN o.total_cents ELSE 0 END), 0) AS consume_cents,
              COALESCE(SUM(CASE WHEN EXISTS (SELECT 1 FROM order_items oi WHERE oi.order_id = o.id AND oi.item_type = 'card_topup') THEN o.total_cents ELSE 0 END), 0) AS topup_cents,
              COALESCE(SUM(CASE WHEN EXISTS (SELECT 1 FROM order_items oi WHERE oi.order_id = o.id AND oi.item_type IN ('card_sale', 'package')) THEN o.total_cents ELSE 0 END), 0) AS package_cents
       FROM orders o
       LEFT JOIN stores st ON st.id = o.store_id
       WHERE ${orderWhere}
       GROUP BY o.store_id
       ORDER BY net_cents DESC`,
      ...orderValues
    );
    return c.json({ from: range.from, to: range.to, groupBy, rows: rows.map(revenueRowStrings) });
  }

  if (groupBy === "service") {
    const rows = await all<Row>(
      c,
      `SELECT COALESCE(oi.service_id, oi.product_id, oi.card_type_id, oi.item_type) AS service_id,
              oi.description_snapshot AS service_name,
              COALESCE(SUM(oi.net_cents), 0) AS revenue_cents,
              COUNT(DISTINCT o.id) AS txn_count,
              CASE WHEN COUNT(DISTINCT o.id) = 0 THEN 0 ELSE ROUND(COALESCE(SUM(oi.net_cents), 0) * 1.0 / COUNT(DISTINCT o.id)) END AS avg_ticket_cents
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       WHERE ${orderWhere}
         AND oi.status = 'active'
       GROUP BY service_id, service_name
       ORDER BY revenue_cents DESC
       LIMIT 200`,
      ...orderValues
    );
    return c.json({ from: range.from, to: range.to, groupBy, rows: rows.map(revenueRowStrings) });
  }

  if (groupBy === "staff") {
    const rows = await all<Row>(
      c,
      `SELECT oi.staff_id,
              s.preferred_name AS staff_name,
              o.store_id,
              st.display_name AS store_name,
              COALESCE(SUM(oi.net_cents), 0) AS revenue_cents,
              COUNT(DISTINCT o.id) AS txn_count,
              CASE WHEN COUNT(DISTINCT o.id) = 0 THEN 0 ELSE ROUND(COALESCE(SUM(oi.net_cents), 0) * 1.0 / COUNT(DISTINCT o.id)) END AS avg_ticket_cents,
              COALESCE(SUM(ce.commission_cents), 0) AS commission_cents
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       LEFT JOIN staff s ON s.id = oi.staff_id
       LEFT JOIN stores st ON st.id = o.store_id
       LEFT JOIN commission_entries ce ON ce.order_item_id = oi.id AND ce.status != 'voided'
       WHERE ${orderWhere}
         AND oi.status = 'active'
         AND oi.staff_id IS NOT NULL
       GROUP BY oi.staff_id, o.store_id
       ORDER BY revenue_cents DESC
       LIMIT 200`,
      ...orderValues
    );
    return c.json({ from: range.from, to: range.to, groupBy, rows: rows.map(revenueRowStrings) });
  }

  if (groupBy === "payment_method") {
    const rows = await all<Row>(
      c,
      `SELECT p.payment_method_id AS payment_method,
              pm.name AS payment_method_display,
              COALESCE(SUM(p.amount_cents), 0) AS amount_cents,
              COUNT(*) AS txn_count
       FROM payments p
       JOIN orders o ON o.id = p.order_id
       LEFT JOIN payment_methods pm ON pm.id = p.payment_method_id
       WHERE ${orderWhere}
         AND p.status = 'posted'
       GROUP BY p.payment_method_id
       ORDER BY amount_cents DESC`,
      ...orderValues
    );
    const total = rows.reduce((sum, row) => sum + Number(row.amount_cents ?? 0), 0);
    return c.json({
      from: range.from,
      to: range.to,
      groupBy,
      rows: rows.map((row) => ({
        ...revenueRowStrings(row),
        share_pct: total > 0 ? Math.round((Number(row.amount_cents ?? 0) / total) * 10000) / 100 : 0
      }))
    });
  }

  const rows = await all<Row>(
    c,
    `SELECT o.business_date AS period,
            COALESCE(SUM(o.subtotal_cents), 0) AS gross_cents,
            COALESCE(SUM(o.total_cents), 0) AS net_cents,
            COALESCE(SUM(CASE WHEN o.status = 'refunded' THEN o.total_cents ELSE 0 END), 0) AS refund_cents,
            COALESCE(SUM(o.gst_cents), 0) AS gst_cents,
            COUNT(*) AS txn_count,
            COUNT(CASE WHEN o.status = 'refunded' THEN 1 END) AS refund_count
     FROM orders o
     WHERE ${orderWhere}
     GROUP BY o.business_date
     ORDER BY o.business_date`,
    ...orderValues
  );
  return c.json({ from: range.from, to: range.to, groupBy: "day", rows: rows.map(revenueRowStrings) });
}

function revenueRowStrings(row: Row): Row {
  const out: Row = { ...row };
  for (const key of [
    "gross_cents",
    "net_cents",
    "refund_cents",
    "gst_cents",
    "consume_cents",
    "topup_cents",
    "package_cents",
    "revenue_cents",
    "avg_ticket_cents",
    "commission_cents",
    "amount_cents"
  ]) {
    if (key in out) out[key] = String(Number(out[key] ?? 0));
  }
  return out;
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
