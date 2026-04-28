/**
 * Salon OS · RBAC middleware factory (C8-B).
 *
 * Exports `requirePermission(key)` — a Hono middleware that:
 *
 *   1. Resolves the caller identity from, in order of precedence:
 *        (a) a Bearer JWT directly (CLI tooling, service-to-service, curl).
 *            Verified via `verifyJwt(…, env.JWT_SECRET)`.
 *        (b) the HttpOnly `salon_os_session` cookie.
 *      Either source populates `c.set('user', …)` with the full JWT-shaped
 *      payload so downstream handlers can read scope without re-parsing.
 *
 *   2. Looks up the permission entry in `api/src/lib/permissions.ts`.
 *
 *   3. Calls `hasPermission(user, key, ctx)` where `ctx` is sourced from the
 *      request's query-string (`storeId` / `entityId`) when the permission
 *      is scope-aware. `ctx` is left empty for global permissions.
 *
 *   4. On failure:
 *        - no identity at all  → 401 `{ ok:false, error:'UNAUTHORIZED' }`
 *        - wrong role          → 403 `{ ok:false, error:'ROLE_FORBIDDEN' }`
 *        - wrong store/entity  → 403 `{ ok:false, error:'SCOPE_MISMATCH' }`
 *      On success the next handler runs and can `c.get('user')`.
 *
 * Design notes:
 *   - We intentionally do NOT reach into the DB from this middleware. The
 *     JWT already carries role + scope; if a role is revoked after token
 *     issue the user is still valid until exp. C8-C will add KV-backed
 *     revocation checks on top.
 *   - The factory returns a FRESH middleware per call so the permission key
 *     is captured in closure — avoids a global registry / stringly-typed
 *     route table. D1-D5 will import this file and wire middleware per
 *     route: `app.get('/members', requirePermission('members:read'), h)`.
 *   - `c.set('user', …)` typing is declared via the Hono `Variables`
 *     generic on the app in `api/src/index.ts`.
 */
import type { Context, MiddlewareHandler } from "hono";
import type { Env } from "../types";
import { verifyJwt, type JwtPayload } from "../auth/jwt";
import {
  PERMISSIONS,
  hasPermission,
  isPermissionKey,
  type PermissionKey
} from "../lib/permissions";

export type RbacVariables = {
  user: JwtPayload;
};

/**
 * Try to resolve identity from an `Authorization: Bearer …` header.
 * Returns null on any failure (missing header, malformed, bad signature,
 * expired) — the middleware falls through to a 401.
 */
async function payloadFromBearer(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  c: Context<any>
): Promise<JwtPayload | null> {
  const auth = c.req.header("authorization") || "";
  if (!auth.toLowerCase().startsWith("bearer ")) return null;
  const token = auth.slice(7).trim();
  if (!token) return null;
  const secret = c.env.JWT_SECRET;
  if (!secret) return null;
  return await verifyJwt(token, secret);
}

/**
 * Extract the `salon_os_session` value out of the raw `Cookie` header.
 *
 * Kept local to this module (rather than shared with
 * `auth/handlers.ts::readSessionCookie`) to avoid importing handler-layer
 * code into middleware. Same semantics — RFC 6265 split on `;`, trim, first
 * `salon_os_session=…` wins, URL-decode with raw fallback.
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
      return raw;
    }
  }
  return null;
}

/**
 * Try to resolve identity from the HttpOnly `salon_os_session` cookie.
 *
 * Returns null on any failure (missing header, empty value, bad signature,
 * expired) — the middleware falls through to a 401.
 */
async function payloadFromCookie(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  c: Context<any>
): Promise<JwtPayload | null> {
  const token = readSessionCookie(c.req.header("cookie"));
  if (!token) return null;
  const secret = c.env.JWT_SECRET;
  if (!secret) return null;
  return await verifyJwt(token, secret);
}

/**
 * Resolve identity. Preference: bearer → cookie. Stored in context on hit.
 *
 * We intentionally do not trust `x-user-*` headers on the public Worker.
 * Those headers are trivial to forge with direct server-side requests unless
 * they are protected by a separate internal signed gateway.
 *
 * Exported separately so tests (and, later, the audit-log middleware in
 * C8-C) can call it without committing to a 401 response.
 */
export async function resolveUser(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  c: Context<any>
): Promise<JwtPayload | null> {
  const fromBearer = await payloadFromBearer(c);
  if (fromBearer) return fromBearer;
  return await payloadFromCookie(c);
}

/**
 * Primary factory. Usage:
 *
 *   app.get('/members', requirePermission('members:read'), membersHandler);
 *
 * The middleware short-circuits with a 401/403 JSON body on failure. On
 * success it stores the resolved JWT payload at `c.get('user')`.
 */
export function requirePermission(
  key: PermissionKey
): MiddlewareHandler<{ Bindings: Env; Variables: RbacVariables }> {
  if (!isPermissionKey(key)) {
    // Guard against typos at mount time. Thrown once at route-register,
    // never at request time.
    throw new Error(`[rbac] unknown permission key: ${key}`);
  }

  return async (c, next) => {
    const user = await resolveUser(c);
    if (!user) {
      return c.json({ ok: false, error: "UNAUTHORIZED" }, 401);
    }

    // C8-D · Temporary sessions issued during the force-change-on-first-
    // login flow carry `purpose:'password-change'` and are only valid for
    // /auth/password/change + /auth/logout (neither of which go through
    // requirePermission). Any other protected route is rejected with a
    // distinct error code so the web layer can redirect to the change-
    // password page rather than treating it like a regular 403.
    if (user.purpose === "password-change") {
      return c.json({ ok: false, error: "MUST_CHANGE_PASSWORD" }, 403);
    }

    // Safe lookup — `key` is guarded by `isPermissionKey` at mount time.
    // Cast away `Record<string, …>` index-signature undefined.
    const entry = PERMISSIONS[key] as typeof PERMISSIONS[string];
    const ctx: { storeId?: string | null; entityId?: string | null } = {};
    if (entry?.scope === "own_store") {
      // Accept common param shapes — `storeId` (camel) and `store_id`
      // (snake). D1-D5 should use camelCase going forward.
      const q = c.req.query();
      ctx.storeId = q.storeId ?? q.store_id ?? null;
    } else if (entry?.scope === "own_entity") {
      const q = c.req.query();
      ctx.entityId = q.entityId ?? q.entity_id ?? null;
    }

    const verdict = hasPermission(user, key, ctx);
    if (!verdict.ok) {
      return c.json(
        { ok: false, error: verdict.code },
        403
      );
    }

    c.set("user", user);
    await next();
  };
}

/**
 * Barebones "just-auth" middleware for routes that should be gated behind a
 * valid session but need no permission check (e.g. `/auth/me` already does
 * its own token parsing, but other future endpoints may want this). Kept
 * here so future contracts don't have to re-invent the identity-resolution
 * logic.
 */
export function requireAuth(): MiddlewareHandler<{
  Bindings: Env;
  Variables: RbacVariables;
}> {
  return async (c, next) => {
    const user = await resolveUser(c);
    if (!user) return c.json({ ok: false, error: "UNAUTHORIZED" }, 401);
    // C8-D · same temp-session guard as requirePermission. requireAuth is
    // a generic gate for routes that only need a valid session but no
    // specific permission; still, a temp-session user should not reach
    // them — they must change their password first.
    if (user.purpose === "password-change") {
      return c.json({ ok: false, error: "MUST_CHANGE_PASSWORD" }, 403);
    }
    c.set("user", user);
    await next();
  };
}
