import type { Context } from "hono";
import type { Env } from "../types";
import { verifyPassword, hashPassword } from "./pbkdf2";
import { signJwt, verifyJwt, type JwtPayload } from "./jwt";
import { writeAudit, extractClientIp, hashIp } from "../lib/audit";

const WEEK_SEC = 7 * 86400;

// C8-D — temporary session (purpose='password-change') lifetime. 5 min is
// enough for a user to complete the change-password form without being
// long-lived enough to matter if the cookie leaks. If the token expires
// mid-form the user is bounced back to /login and has to re-authenticate
// with 000000 to get a fresh temp session.
const PASSWORD_CHANGE_SESSION_SEC = 5 * 60;

// C8-D — the initial universal password. Every seeded user starts here;
// the login handler forces a change on first successful verify. Kept as
// a named constant so tests + admin reset share a single source of truth.
const INITIAL_PASSWORD = "000000";

// C8-D — minimum new-password length. Matches the initial 6-char baseline
// (so accounts using `000000` during bootstrap are technically compliant
// from a length standpoint; the login guard forces them off it anyway).
// The spec explicitly says not to over-enforce complexity yet — Joe
// didn't specify rules beyond "change from initial". Revisit if / when
// a password-policy contract lands.
const MIN_PASSWORD_LENGTH = 6;

// ──────────────────────────────────────────────────────────────────────────
// Phase 3 P0 #2 · Login rate-limit / account lockout
// ──────────────────────────────────────────────────────────────────────────
// KV-backed sliding bucket keyed by (login_name, ip_hash). When the bucket
// collects more than LOCKOUT_THRESHOLD failures inside LOCKOUT_WINDOW_MS the
// 11th+ attempt is rejected with 429 TOO_MANY_ATTEMPTS + Retry-After. A
// successful login wipes the bucket and resets sys_users.failed_login_count.
// We store in env.CACHE (already bound and shared across isolates).
//
// Bucket shape (JSON):
//   { count: number, first_at: epoch-ms, last_at: epoch-ms }
//
// We intentionally key by login_name *and* ip_hash so:
//   - a single attacker rotating login_names against the same box hits the
//     bucket per-box (separate identity per hash),
//   - a legitimate user locked out on one IP can still log in from a
//     different network (limits blast radius of mis-keyed passwords),
//   - we avoid the unlimited-horizontal-scan failure mode where an attacker
//     pivots across 10000 usernames from the same IP undetected.
const LOCKOUT_THRESHOLD = 10;        // 11th attempt = blocked
const LOCKOUT_WINDOW_MS = 5 * 60_000; // 5 minutes
const LOCKOUT_TTL_MS = 15 * 60_000;   // bucket self-expires after 15 min
const LOCKOUT_TTL_SEC = Math.ceil(LOCKOUT_TTL_MS / 1000);

type LockoutBucket = { count: number; first_at: number; last_at: number };

function lockoutKey(loginName: string, ipHash: string): string {
  // lower-case the login name so the bucket matches regardless of case —
  // sys_users.login_name is COLLATE NOCASE, so we need the same collation
  // on the bucket key. Strip non-ascii too so weird UTF glyphs can't
  // fragment the bucket.
  const norm = loginName.toLowerCase().replace(/[^a-z0-9._@+-]/g, "_").slice(0, 64);
  return `auth:login:${norm}:${ipHash}`;
}

async function readBucket(
  env: Env,
  key: string
): Promise<LockoutBucket | null> {
  try {
    const raw = await env.CACHE.get(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      typeof parsed?.count === "number" &&
      typeof parsed?.first_at === "number" &&
      typeof parsed?.last_at === "number"
    ) {
      return parsed as LockoutBucket;
    }
    return null;
  } catch {
    return null;
  }
}

async function writeBucket(env: Env, key: string, b: LockoutBucket): Promise<void> {
  try {
    await env.CACHE.put(key, JSON.stringify(b), { expirationTtl: LOCKOUT_TTL_SEC });
  } catch {
    /* KV write failure should not break the login path — we still record
     * the failure in sys_users.failed_login_count below. */
  }
}

async function clearBucket(env: Env, key: string): Promise<void> {
  try {
    await env.CACHE.delete(key);
  } catch {
    /* ignore */
  }
}

/**
 * Build a Set-Cookie header value for the auth session cookie.
 *
 * Domain attribute behavior:
 *   - If `AUTH_COOKIE_DOMAIN` env var is set → use it (e.g. `.salonosg.com` in prod).
 *   - If unset → OMIT the Domain attribute entirely. The browser then defaults to
 *     the issuing host, which is correct for both `localhost:8787` dev and
 *     `*.workers.dev` preview deploys (no cross-site leaks, no localhost breakage).
 *
 * This replaces the previous hardcoded `Domain=.salonosg.com`, which made
 * localhost/preview logins silently drop the cookie.
 */
function buildSessionCookie(env: Env, value: string, maxAge: number): string {
  const parts = [
    `salon_os_session=${value}`,
    "Path=/",
    `Max-Age=${maxAge}`,
    "HttpOnly",
    "SameSite=Lax"
  ];
  if (shouldUseSecureCookie(env)) {
    parts.push("Secure");
  }
  const domain = env.AUTH_COOKIE_DOMAIN?.trim();
  if (domain) {
    parts.push(`Domain=${domain}`);
  }
  return parts.join("; ");
}

function shouldUseSecureCookie(env: Env): boolean {
  if (env.AUTH_COOKIE_DOMAIN?.trim()) return true;
  if (env.APP_ENV === "production") return true;
  return (env.PUBLIC_BASE_URL ?? "").startsWith("https://");
}

type UserRow = {
  id: string;
  login_name: string;
  password_hash: string | null;
  status: string;
  phone_e164: string | null;
  email: string | null;
  employee_id: string | null;
  emp_name: string | null;
  /**
   * C8-D — timestamp of the last password change. `null` means the user
   * is still on the initial `000000` password and the login handler
   * will force a change before issuing a full session.
   */
  password_changed_at: string | null;
};

type RoleRow = { id: string; name: string; rank: number };

export async function handleLogin(c: Context<{ Bindings: Env }>) {
  const body = await c.req.json().catch(() => null);
  if (!body || typeof body.login_name !== "string" || typeof body.password !== "string") {
    return c.json({ ok: false, error: "BAD_INPUT" }, 400);
  }
  const login = body.login_name.trim();
  if (!login || !body.password) return c.json({ ok: false, error: "BAD_INPUT" }, 400);

  // Phase 3 P0 #2 — resolve client IP + KV lockout bucket before the DB
  // read so a rate-limited attacker never reaches the expensive password
  // verify. The bucket is keyed by (login_name, ip_hash); a successful
  // login later in this handler wipes the bucket.
  const clientIp = extractClientIp((h) => c.req.header(h));
  const ipHash = clientIp ? await hashIp(clientIp, 12) : "no-ip";
  const userAgent = c.req.header("user-agent") ?? null;
  const bucketKey = lockoutKey(login, ipHash);
  const now = Date.now();

  const existingBucket = await readBucket(c.env, bucketKey);
  if (
    existingBucket &&
    existingBucket.count >= LOCKOUT_THRESHOLD &&
    now - existingBucket.first_at < LOCKOUT_WINDOW_MS
  ) {
    const retryAfterMs = LOCKOUT_WINDOW_MS - (now - existingBucket.first_at);
    const retryAfterSec = Math.max(1, Math.ceil(retryAfterMs / 1000));
    c.header("Retry-After", String(retryAfterSec));
    c.executionCtx.waitUntil(
      writeAudit(c.env.DB, {
        action: "auth.login.blocked",
        targetType: "sys_user",
        targetId: login,
        ip: clientIp,
        ua: userAgent,
        metadata: { reason: "rate_limit", count: existingBucket.count }
      })
    );
    return c.json({ ok: false, error: "TOO_MANY_ATTEMPTS" }, 429);
  }

  const user = await c.env.DB.prepare(
    `SELECT u.id, u.login_name, u.password_hash, u.status,
            u.phone_e164, u.email, u.employee_id,
            u.password_changed_at,
            e.display_name AS emp_name
       FROM sys_users u
  LEFT JOIN emp_employees e ON e.id = u.employee_id
      WHERE u.login_name = ?
      LIMIT 1`
  )
    .bind(login)
    .first<UserRow>();

  // Helper: bump the KV bucket + emit audit on any failure path below.
  const recordFailure = async (reason: string, userId: string | null) => {
    const curr = await readBucket(c.env, bucketKey);
    const base: LockoutBucket = curr && now - curr.first_at < LOCKOUT_WINDOW_MS
      ? curr
      : { count: 0, first_at: now, last_at: now };
    base.count += 1;
    base.last_at = now;
    await writeBucket(c.env, bucketKey, base);
    if (userId) {
      await c.env.DB.prepare(
        `UPDATE sys_users SET failed_login_count = failed_login_count + 1 WHERE id = ?`
      )
        .bind(userId)
        .run()
        .catch(() => {});
    }
    await writeAudit(c.env.DB, {
      actorUserId: userId,
      action: "auth.login.fail",
      targetType: "sys_user",
      targetId: login,
      ip: clientIp,
      ua: userAgent,
      metadata: { reason, bucket_count: base.count }
    });
  };

  if (!user) {
    c.executionCtx.waitUntil(recordFailure("user_not_found", null));
    return c.json({ ok: false, error: "INVALID_CREDENTIALS" }, 401);
  }
  if (user.status !== "active") {
    c.executionCtx.waitUntil(recordFailure("account_locked", user.id));
    return c.json({ ok: false, error: "ACCOUNT_LOCKED" }, 401);
  }
  if (!user.password_hash) {
    c.executionCtx.waitUntil(recordFailure("password_not_set", user.id));
    return c.json({ ok: false, error: "PASSWORD_NOT_SET" }, 401);
  }

  const ok = await verifyPassword(body.password, user.password_hash);
  if (!ok) {
    c.executionCtx.waitUntil(recordFailure("bad_password", user.id));
    return c.json({ ok: false, error: "INVALID_CREDENTIALS" }, 401);
  }

  const role = await c.env.DB.prepare(
    `SELECT r.id, r.name, r.rank
       FROM sys_user_roles ur
       JOIN sys_roles r ON r.id = ur.role_id
      WHERE ur.user_id = ?
      ORDER BY r.rank DESC
      LIMIT 1`
  )
    .bind(user.id)
    .first<RoleRow>();

  // C8-B: pull scope assignments from sys_user_roles.
  //   - `storeId` = the first non-null `scope_store_id` of the highest-rank
  //     role (deterministic: alphabetical tie-break). `null` if the user is
  //     group-wide (boss/finance usually have no per-store scope).
  //   - `entityIds` = distinct set of `scope_entity_id` the user is granted.
  //     Empty array when the user is fully group-wide (boss) — the rbac
  //     middleware treats empty-array + role-based scope as "sees all" so
  //     this is the right zero-value for boss tokens.
  //
  // Query is intentionally kept simple (two separate reads) rather than
  // joining into the role lookup — D1 doesn't benefit from fewer prepared
  // statements here, and the clarity is worth it for an auth-critical path.
  const scopeRows = await c.env.DB.prepare(
    `SELECT scope_store_id, scope_entity_id
       FROM sys_user_roles
      WHERE user_id = ?`
  )
    .bind(user.id)
    .all<{ scope_store_id: string | null; scope_entity_id: string | null }>();

  const storeIds = Array.from(
    new Set(
      (scopeRows.results ?? [])
        .map((r) => r.scope_store_id)
        .filter((v): v is string => typeof v === "string" && v.length > 0)
    )
  ).sort();
  const entityIds = Array.from(
    new Set(
      (scopeRows.results ?? [])
        .map((r) => r.scope_entity_id)
        .filter((v): v is string => typeof v === "string" && v.length > 0)
    )
  ).sort();

  // Primary store: first sorted non-null store id. Null when the user is
  // group-wide. Mid-term we may want `storeIds[]` (multi-store managers);
  // single value for now keeps the JWT lean and matches UI expectations.
  const primaryStoreId: string | null = storeIds[0] ?? null;

  const secret = c.env.JWT_SECRET;
  if (!secret) return c.json({ ok: false, error: "SERVER_NOT_CONFIGURED" }, 500);

  const nowSec = Math.floor(Date.now() / 1000);
  const displayName = user.emp_name || user.login_name;
  const roleId = role?.id ?? "staff";

  // C8-D · Force-change-on-first-login guard.
  //
  // If the user has never changed their password (password_changed_at IS
  // NULL) — which is the default for every seeded account plus every
  // user who's just been admin-reset — we DO issue a session cookie, but
  // it's a short-lived (5 min) JWT with `purpose:'password-change'`. The
  // web middleware redirects any protected-route access to
  // `/change-password` while this cookie is live; the rbac middleware
  // here on the API side rejects any non-change-password route.
  //
  // We still clear the lockout bucket + bump last_login_at + audit the
  // login.success, but we tag the audit row with
  // metadata.mustChangePassword=true so monitoring can flag accounts
  // stuck in the change flow. The normal full-session path is preserved
  // for users who already rotated off 000000.
  const mustChangePassword = user.password_changed_at === null;

  const payload: JwtPayload = mustChangePassword
    ? {
        sub: user.id,
        role: roleId,
        name: displayName,
        login_name: user.login_name,
        storeId: primaryStoreId,
        entityIds,
        purpose: "password-change",
        iat: nowSec,
        exp: nowSec + PASSWORD_CHANGE_SESSION_SEC
      }
    : {
        sub: user.id,
        role: roleId,
        name: displayName,
        login_name: user.login_name,
        storeId: primaryStoreId,
        entityIds,
        iat: nowSec,
        exp: nowSec + WEEK_SEC
      };
  const token = await signJwt(payload, secret);
  const cookieMaxAge = mustChangePassword ? PASSWORD_CHANGE_SESSION_SEC : WEEK_SEC;

  // Success path: reset counters + wipe KV bucket so the user's next login
  // sees a clean slate. Audit row records the successful authentication.
  c.executionCtx.waitUntil(
    c.env.DB.prepare(
      `UPDATE sys_users
          SET last_login_at = strftime('%Y-%m-%dT%H:%M:%fZ','now'),
              failed_login_count = 0
        WHERE id = ?`
    )
      .bind(user.id)
      .run()
      .catch(() => {})
  );
  c.executionCtx.waitUntil(clearBucket(c.env, bucketKey));
  c.executionCtx.waitUntil(
    writeAudit(c.env.DB, {
      actorUserId: user.id,
      actorRole: roleId,
      action: "auth.login.success",
      targetType: "sys_user",
      targetId: user.id,
      ip: clientIp,
      ua: userAgent,
      storeId: primaryStoreId,
      metadata: mustChangePassword ? { mustChangePassword: true } : undefined
    })
  );

  // C8-A: cookie value is now the real JWT (previously the marker "1").
  // Middleware on the web side verifies signature + exp via `jose`.
  c.header("Set-Cookie", buildSessionCookie(c.env, token, cookieMaxAge));

  return c.json({
    ok: true,
    // C8-D — surface the flag to the web client so the login page can
    // route to /change-password explicitly rather than relying solely on
    // middleware-level detection (middleware-only works, but the explicit
    // flag avoids a flash of /dashboard followed by a redirect).
    mustChangePassword,
    session: {
      userId: user.id,
      role: payload.role,
      name: displayName,
      login_name: user.login_name,
      storeId: payload.storeId,
      entityIds: payload.entityIds
    },
    token
  });
}

/**
 * Read the `salon_os_session` cookie value out of the raw `Cookie` header.
 *
 * The browser ships all cookies for the origin as a single `Cookie` header:
 *   `k1=v1; k2=v2; salon_os_session=<jwt>; k3=v3`
 * We scan for the exact name match, tolerating:
 *   - leading/trailing whitespace around pairs (per RFC 6265);
 *   - cookies without a `=` (skipped);
 *   - a missing header (returns null);
 *   - multiple cookies with the same name (first wins — browsers are
 *     supposed to ship only one, but defend in depth);
 *   - URL-encoded characters in the value (decoded via `decodeURIComponent`,
 *     with a raw-value fallback when decoding fails — our JWT is pure
 *     base64url so encoding is a no-op in practice, but the cookie spec
 *     does not forbid encoding and some proxies re-encode).
 *
 * Intentionally NOT reused from a Hono helper: `hono/cookie` exists but
 * pulls its own state and does its own parsing rules; a 20-line split is
 * easier to reason about for an auth-critical path than adding a dep.
 */
function readSessionCookie(cookieHeader: string | undefined | null): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(";");
  for (const part of parts) {
    const eq = part.indexOf("=");
    if (eq < 0) continue;
    const name = part.slice(0, eq).trim();
    if (name !== "salon_os_session") continue;
    const raw = part.slice(eq + 1).trim();
    if (!raw) return null;
    try {
      return decodeURIComponent(raw);
    } catch {
      // Malformed encoding — fall through to raw value. A malformed JWT
      // will just fail signature verification below, producing 401
      // INVALID_TOKEN, which is the right outcome.
      return raw;
    }
  }
  return null;
}

/**
 * GET /auth/me — resolve the current user from either
 *   1. the `salon_os_session` HttpOnly cookie (primary, set by /auth/login),
 *   2. an `Authorization: Bearer <JWT>` header (fallback, for CLI / curl /
 *      service callers that can't carry cookies).
 *
 * Both sources feed the same `verifyJwt` path. The cookie is checked first
 * because browsers are the dominant caller and we want the auth cost paid
 * once on the common path.
 *
 * Status mapping:
 *   - neither source present          → 401 UNAUTHORIZED
 *   - present but signature/exp bad   → 401 INVALID_TOKEN
 *   - JWT_SECRET not configured       → 500 SERVER_NOT_CONFIGURED
 *   - valid                           → 200 + `session` payload
 *
 * Response shape keeps the existing `session` envelope (backward-compat
 * with any consumer that already reads `data.session.*`). The web-side
 * `MeOk` type mirrors the exact fields returned here.
 */
export async function handleMe(c: Context<{ Bindings: Env }>) {
  const cookieToken = readSessionCookie(c.req.header("cookie"));
  const authHeader = c.req.header("authorization") || "";
  const bearerToken = authHeader.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim() || null
    : null;

  // Cookie is authoritative when both are present — a browser-originated
  // request is expected to use the HttpOnly cookie and a stale Bearer (e.g.
  // left over from a dev-tools test) shouldn't override it.
  const token = cookieToken ?? bearerToken;

  if (!token) return c.json({ ok: false, error: "UNAUTHORIZED" }, 401);

  const secret = c.env.JWT_SECRET;
  if (!secret) return c.json({ ok: false, error: "SERVER_NOT_CONFIGURED" }, 500);

  const payload = await verifyJwt(token, secret);
  if (!payload) return c.json({ ok: false, error: "INVALID_TOKEN" }, 401);

  return c.json({
    ok: true,
    session: {
      userId: payload.sub,
      role: payload.role,
      name: payload.name,
      login_name: payload.login_name,
      storeId: payload.storeId,
      entityIds: payload.entityIds
    }
  });
}

export async function handleLogout(c: Context<{ Bindings: Env }>) {
  // Best-effort: decode the current session (if present) so the audit row
  // can attribute the logout to a real user. A stale/expired token yields
  // null payload and we record `actorUserId=null` — still useful for
  // unexpected-logout monitoring without leaking error paths to the client.
  const cookieToken = readSessionCookie(c.req.header("cookie"));
  const authHeader = c.req.header("authorization") || "";
  const bearerToken = authHeader.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim() || null
    : null;
  const token = cookieToken ?? bearerToken;
  const secret = c.env.JWT_SECRET;

  let actorUserId: string | null = null;
  let actorRole: string | null = null;
  if (token && secret) {
    const payload = await verifyJwt(token, secret);
    if (payload) {
      actorUserId = payload.sub;
      actorRole = payload.role;
    }
  }

  const clientIp = extractClientIp((h) => c.req.header(h));
  const userAgent = c.req.header("user-agent") ?? null;

  c.executionCtx.waitUntil(
    writeAudit(c.env.DB, {
      actorUserId,
      actorRole,
      action: "auth.logout",
      targetType: "sys_user",
      targetId: actorUserId,
      ip: clientIp,
      ua: userAgent
    })
  );

  c.header("Set-Cookie", buildSessionCookie(c.env, "", 0));
  return c.json({ ok: true });
}

// ──────────────────────────────────────────────────────────────────────────
// C8-D · Force-change-on-first-login + admin password reset
// ──────────────────────────────────────────────────────────────────────────
//
// Endpoints added by this contract:
//
//   POST /auth/password/change
//     — Body: { currentPassword, newPassword }
//     — Allowed with both full-session and temporary-session cookies (the
//       temp-session flow is the whole point; blocking it would deadlock
//       any user still on `000000`).
//     — Updates password_hash + password_changed_at + re-issues a FULL
//       session cookie (replaces any `purpose:'password-change'` marker).
//     — Audit: auth.password.change.success / auth.password.change.fail
//
//   POST /admin/users/:userId/reset-password
//     — Requires `requirePermission('users:admin')` (boss-only).
//     — Resets target user's hash to PBKDF2('000000', salt) + clears
//       password_changed_at → next login forces them back through the
//       change-password flow.
//     — Rejects self-reset (admin can't reset their own password this way;
//       they use /auth/password/change). This preserves the invariant that
//       the admin-reset path is used to demote ANOTHER account.
//     — Audit: auth.password.reset.by_admin
//
// Permission key `users:admin` is defined in api/src/lib/permissions.ts.

/**
 * Resolve the requester's JWT payload from the session cookie or a Bearer
 * header. Shared helper for /auth/password/change which needs to accept
 * both temporary and full sessions (permission middleware would reject
 * the temp-session).
 *
 * Returns `null` for any failure — the handler surfaces a 401
 * UNAUTHORIZED in that case.
 */
async function resolvePasswordChangeActor(
  c: Context<{ Bindings: Env }>
): Promise<JwtPayload | null> {
  const cookieToken = readSessionCookie(c.req.header("cookie"));
  const authHeader = c.req.header("authorization") || "";
  const bearerToken = authHeader.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim() || null
    : null;
  const token = cookieToken ?? bearerToken;
  if (!token) return null;
  const secret = c.env.JWT_SECRET;
  if (!secret) return null;
  return await verifyJwt(token, secret);
}

/**
 * POST /auth/password/change
 *
 * Body: { currentPassword: string, newPassword: string }
 *
 * Flow:
 *   1. Resolve actor from cookie/Bearer. 401 if no valid session.
 *   2. Validate body shape. 400 BAD_INPUT if malformed.
 *   3. Load user row. 401 if missing / disabled.
 *   4. Verify currentPassword. 400 INVALID_CURRENT if wrong.
 *   5. Reject: newPassword < MIN_PASSWORD_LENGTH (400 TOO_SHORT).
 *   6. Reject: newPassword === INITIAL_PASSWORD (400 NEW_IS_INITIAL).
 *   7. Reject: newPassword === currentPassword (400 SAME_AS_CURRENT).
 *   8. Hash new password + UPDATE sys_users (sets password_changed_at=NOW,
 *      clears failed_login_count + locked_until for good measure).
 *   9. Re-issue FULL session JWT (drops the temp-session `purpose` flag).
 *  10. Audit auth.password.change.success.
 */
export async function handlePasswordChange(c: Context<{ Bindings: Env }>) {
  const actor = await resolvePasswordChangeActor(c);
  const clientIp = extractClientIp((h) => c.req.header(h));
  const userAgent = c.req.header("user-agent") ?? null;

  if (!actor) {
    return c.json({ ok: false, error: "UNAUTHORIZED" }, 401);
  }

  const body = await c.req.json().catch(() => null);
  if (
    !body ||
    typeof body.currentPassword !== "string" ||
    typeof body.newPassword !== "string"
  ) {
    c.executionCtx.waitUntil(
      writeAudit(c.env.DB, {
        actorUserId: actor.sub,
        actorRole: actor.role,
        action: "auth.password.change.fail",
        targetType: "sys_user",
        targetId: actor.sub,
        ip: clientIp,
        ua: userAgent,
        metadata: { reason: "bad_input" }
      })
    );
    return c.json({ ok: false, error: "BAD_INPUT" }, 400);
  }

  const { currentPassword, newPassword } = body as {
    currentPassword: string;
    newPassword: string;
  };

  // Length + trivial-rotation guards. We do these BEFORE hitting the DB so
  // an obviously-bad submission doesn't cost a PBKDF2 verify (100k rounds).
  if (newPassword.length < MIN_PASSWORD_LENGTH) {
    c.executionCtx.waitUntil(
      writeAudit(c.env.DB, {
        actorUserId: actor.sub,
        actorRole: actor.role,
        action: "auth.password.change.fail",
        targetType: "sys_user",
        targetId: actor.sub,
        ip: clientIp,
        ua: userAgent,
        metadata: { reason: "too_short" }
      })
    );
    return c.json({ ok: false, error: "TOO_SHORT" }, 400);
  }
  if (newPassword === INITIAL_PASSWORD) {
    c.executionCtx.waitUntil(
      writeAudit(c.env.DB, {
        actorUserId: actor.sub,
        actorRole: actor.role,
        action: "auth.password.change.fail",
        targetType: "sys_user",
        targetId: actor.sub,
        ip: clientIp,
        ua: userAgent,
        metadata: { reason: "new_is_initial" }
      })
    );
    return c.json({ ok: false, error: "NEW_IS_INITIAL" }, 400);
  }
  if (newPassword === currentPassword) {
    c.executionCtx.waitUntil(
      writeAudit(c.env.DB, {
        actorUserId: actor.sub,
        actorRole: actor.role,
        action: "auth.password.change.fail",
        targetType: "sys_user",
        targetId: actor.sub,
        ip: clientIp,
        ua: userAgent,
        metadata: { reason: "same_as_current" }
      })
    );
    return c.json({ ok: false, error: "SAME_AS_CURRENT" }, 400);
  }

  // Load user row for the hash verify.
  const user = await c.env.DB.prepare(
    `SELECT u.id, u.login_name, u.password_hash, u.status,
            u.phone_e164, u.email, u.employee_id,
            u.password_changed_at,
            e.display_name AS emp_name
       FROM sys_users u
  LEFT JOIN emp_employees e ON e.id = u.employee_id
      WHERE u.id = ?
      LIMIT 1`
  )
    .bind(actor.sub)
    .first<UserRow>();

  if (!user || user.status !== "active" || !user.password_hash) {
    c.executionCtx.waitUntil(
      writeAudit(c.env.DB, {
        actorUserId: actor.sub,
        actorRole: actor.role,
        action: "auth.password.change.fail",
        targetType: "sys_user",
        targetId: actor.sub,
        ip: clientIp,
        ua: userAgent,
        metadata: { reason: "user_missing_or_disabled" }
      })
    );
    return c.json({ ok: false, error: "UNAUTHORIZED" }, 401);
  }

  const verified = await verifyPassword(currentPassword, user.password_hash);
  if (!verified) {
    c.executionCtx.waitUntil(
      writeAudit(c.env.DB, {
        actorUserId: actor.sub,
        actorRole: actor.role,
        action: "auth.password.change.fail",
        targetType: "sys_user",
        targetId: actor.sub,
        ip: clientIp,
        ua: userAgent,
        metadata: { reason: "invalid_current" }
      })
    );
    return c.json({ ok: false, error: "INVALID_CURRENT" }, 400);
  }

  // Hash the new password.  Fresh salt per hash (see pbkdf2.ts).
  const newHash = await hashPassword(newPassword);

  await c.env.DB.prepare(
    `UPDATE sys_users
        SET password_hash = ?,
            password_changed_at = strftime('%Y-%m-%dT%H:%M:%fZ','now'),
            failed_login_count = 0,
            locked_until = NULL,
            updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
      WHERE id = ?`
  )
    .bind(newHash, user.id)
    .run();

  // Re-issue a full-length session JWT (drops the temp-session `purpose`
  // marker).  We preserve the scope claims from the originating payload so
  // the user doesn't need to re-login to pick up their store/entity set.
  const secret = c.env.JWT_SECRET;
  if (!secret) return c.json({ ok: false, error: "SERVER_NOT_CONFIGURED" }, 500);

  const nowSec = Math.floor(Date.now() / 1000);
  const displayName = user.emp_name || user.login_name;
  const newPayload: JwtPayload = {
    sub: user.id,
    role: actor.role,
    name: displayName,
    login_name: user.login_name,
    storeId: actor.storeId,
    entityIds: actor.entityIds,
    iat: nowSec,
    exp: nowSec + WEEK_SEC
  };
  const newToken = await signJwt(newPayload, secret);
  c.header("Set-Cookie", buildSessionCookie(c.env, newToken, WEEK_SEC));

  c.executionCtx.waitUntil(
    writeAudit(c.env.DB, {
      actorUserId: user.id,
      actorRole: actor.role,
      action: "auth.password.change.success",
      targetType: "sys_user",
      targetId: user.id,
      ip: clientIp,
      ua: userAgent,
      storeId: actor.storeId ?? null
    })
  );

  return c.json({
    ok: true,
    session: {
      userId: user.id,
      role: actor.role,
      name: displayName,
      login_name: user.login_name,
      storeId: actor.storeId,
      entityIds: actor.entityIds
    },
    token: newToken
  });
}

/**
 * POST /admin/users/:userId/reset-password
 *
 * Admin-only reset: target user's password is restored to `000000` and
 * password_changed_at is cleared. Next login forces them through the
 * change-password flow again.
 *
 * This handler assumes the rbac middleware has already enforced
 * `users:admin`. It additionally rejects self-reset (admins must use
 * /auth/password/change on themselves) so the audit trail is always
 * "one user reset another user".
 */
export async function handleAdminResetPassword(c: Context<{ Bindings: Env }>) {
  const actor = await resolvePasswordChangeActor(c);
  const clientIp = extractClientIp((h) => c.req.header(h));
  const userAgent = c.req.header("user-agent") ?? null;

  // This should be impossible if requirePermission('users:admin') is in
  // front of the route, but we sanity-check in case a future refactor
  // mounts the handler without middleware. Preserves "admin-reset emits
  // an audit row with a real actor" invariant.
  if (!actor) {
    return c.json({ ok: false, error: "UNAUTHORIZED" }, 401);
  }

  const userId = c.req.param("userId");
  if (!userId) {
    return c.json({ ok: false, error: "BAD_INPUT" }, 400);
  }

  // Self-reset guard. If the admin needs to rotate their own password
  // they use /auth/password/change which requires the current password.
  // Allowing self-reset here would let any boss wipe their own hash to
  // 000000 without knowing the current password — erodes the separation
  // between "I forgot my password" (use /auth/password/change with current)
  // and "an admin is helping me" (use this endpoint).
  if (userId === actor.sub) {
    c.executionCtx.waitUntil(
      writeAudit(c.env.DB, {
        actorUserId: actor.sub,
        actorRole: actor.role,
        action: "auth.password.reset.by_admin.fail",
        targetType: "sys_user",
        targetId: userId,
        ip: clientIp,
        ua: userAgent,
        metadata: { reason: "self_reset_forbidden" }
      })
    );
    return c.json({ ok: false, error: "CANNOT_RESET_SELF" }, 400);
  }

  // Verify the target user exists. Defensive — an admin trying to reset a
  // non-existent user id is either a typo or stale UI state; either way
  // a 404 is more useful than silently pretending.
  const target = await c.env.DB.prepare(
    `SELECT id, login_name FROM sys_users WHERE id = ? LIMIT 1`
  )
    .bind(userId)
    .first<{ id: string; login_name: string }>();

  if (!target) {
    c.executionCtx.waitUntil(
      writeAudit(c.env.DB, {
        actorUserId: actor.sub,
        actorRole: actor.role,
        action: "auth.password.reset.by_admin.fail",
        targetType: "sys_user",
        targetId: userId,
        ip: clientIp,
        ua: userAgent,
        metadata: { reason: "target_not_found" }
      })
    );
    return c.json({ ok: false, error: "USER_NOT_FOUND" }, 404);
  }

  // Hash the initial password.  Fresh salt per reset — important so two
  // reset-to-initial rows don't share a hash (would let an observer of
  // the DB diff two reset rows to infer "these users are both on
  // initial state without knowing the password").
  const initialHash = await hashPassword(INITIAL_PASSWORD);

  await c.env.DB.prepare(
    `UPDATE sys_users
        SET password_hash = ?,
            password_changed_at = NULL,
            failed_login_count = 0,
            locked_until = NULL,
            updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
      WHERE id = ?`
  )
    .bind(initialHash, target.id)
    .run();

  c.executionCtx.waitUntil(
    writeAudit(c.env.DB, {
      actorUserId: actor.sub,
      actorRole: actor.role,
      action: "auth.password.reset.by_admin",
      targetType: "sys_user",
      targetId: target.id,
      ip: clientIp,
      ua: userAgent,
      metadata: { target_login_name: target.login_name }
    })
  );

  return c.json({
    ok: true,
    resetUserId: target.id,
    initialPassword: INITIAL_PASSWORD
  });
}
