/**
 * Salon OS · Web Middleware JWT Verification (C8-A)
 *
 * Edge-runtime compatible wrapper around `jose.jwtVerify`. The Worker API
 * signs with HS256 using `JWT_SECRET` (see api/src/auth/jwt.ts); this module
 * validates the signature + expiry and returns the typed payload.
 *
 * Intentionally:
 *   - NO Node `crypto` imports (Edge runtime safe).
 *   - NO `process.env` access at module load — secret is read per-call from
 *     the caller, which reads it from `process.env.JWT_SECRET` (server-only,
 *     never exposed to the client bundle).
 *   - Returns `null` on any invalid/expired/tampered token rather than
 *     throwing, so middleware can branch cleanly.
 */
import { jwtVerify } from 'jose';

/**
 * Shape of the JWT payload issued by the API login handler.
 * Keep in sync with `api/src/auth/jwt.ts :: JwtPayload`.
 *
 * C8-B adds `storeId` / `entityIds` scope claims so the edge middleware can
 * forward richer `x-user-store-id` / `x-user-entity-ids` headers to the
 * Worker's rbac middleware.
 */
export type VerifiedJwtPayload = {
  sub: string;
  role: string;
  lean_role?: string;
  name: string;
  login_name: string;
  storeId: string | null;
  storeIds: string[];
  entityIds: string[];
  /**
   * C8-D — when `'password-change'` the token is a short-lived (5 min)
   * temp session issued after a successful first-login password verify.
   * The web middleware redirects any protected-route access to
   * /change-password while this is set. Undefined on normal full-session
   * tokens.
   */
  purpose?: 'password-change';
  sessionVersion?: number;
  iat: number;
  exp: number;
};

const encoder = new TextEncoder();

/**
 * Verify an HS256-signed JWT issued by the API.
 *
 * @param token  the raw compact JWS string (3 base64url parts joined by '.').
 * @param secret the shared secret (must match Worker's `JWT_SECRET`).
 * @returns the decoded payload on success, or `null` on any failure
 *          (bad signature, malformed, expired, missing required claims).
 */
export async function verifyJwt(
  token: string | undefined | null,
  secret: string | undefined | null
): Promise<VerifiedJwtPayload | null> {
  if (!token || typeof token !== 'string') return null;
  if (!secret || typeof secret !== 'string') return null;

  // Reject obviously-malformed tokens before calling into jose.
  if (token.split('.').length !== 3) return null;

  try {
    const key = encoder.encode(secret);
    const { payload } = await jwtVerify(token, key, {
      algorithms: ['HS256']
      // iss/aud deliberately omitted — API does not set them yet. Add here
      // if/when the Worker starts emitting them.
    });

    // Shape-check required claims. `jose` already enforces `exp` freshness
    // when present; we additionally insist `iat <= now` (clock sanity) and
    // that the identity claims are strings.
    const now = Math.floor(Date.now() / 1000);
    if (typeof payload.sub !== 'string' || !payload.sub) return null;
    if (typeof payload.exp !== 'number' || payload.exp <= now) return null;
    if (typeof payload.iat !== 'number' || payload.iat > now + 60) return null; // 60s skew

    const role =
      typeof (payload as { role?: unknown }).role === 'string'
        ? ((payload as { role: string }).role)
        : 'staff';
    const name =
      typeof (payload as { name?: unknown }).name === 'string'
        ? ((payload as { name: string }).name)
        : '';
    const login_name =
      typeof (payload as { login_name?: unknown }).login_name === 'string'
        ? ((payload as { login_name: string }).login_name)
        : '';

    // C8-B — scope claims. Forward-compatible: if the issuing API is still
    // on pre-C8-B shape (no storeId / entityIds), fall back to `null` /
    // `[]` so existing sessions remain valid during rollout rather than
    // bouncing everyone to /login.
    const storeIdRaw = (payload as { storeId?: unknown }).storeId;
    const storeId: string | null =
      typeof storeIdRaw === 'string' && storeIdRaw.length > 0 ? storeIdRaw : null;
    const storeIdsRaw = (payload as { storeIds?: unknown }).storeIds;
    const storeIds = Array.isArray(storeIdsRaw)
      ? storeIdsRaw.filter((v): v is string => typeof v === 'string' && v.length > 0)
      : storeId
        ? [storeId]
        : [];

    const entityIdsRaw = (payload as { entityIds?: unknown }).entityIds;
    const entityIds: string[] = Array.isArray(entityIdsRaw)
      ? (entityIdsRaw.filter(
          (v): v is string => typeof v === 'string' && v.length > 0
        ))
      : [];

    // C8-D — read the `purpose` claim.  Only `'password-change'` is
    // semantically meaningful today; any other string is treated as
    // undefined (forward-compat with future purpose values).
    const purposeRaw = (payload as { purpose?: unknown }).purpose;
    const purpose: VerifiedJwtPayload['purpose'] =
      purposeRaw === 'password-change' ? 'password-change' : undefined;
    const leanRoleRaw = (payload as { lean_role?: unknown }).lean_role;
    const lean_role = typeof leanRoleRaw === 'string' ? leanRoleRaw : undefined;
    const sessionVersionRaw = (payload as { sessionVersion?: unknown }).sessionVersion;
    const sessionVersion = typeof sessionVersionRaw === 'number' ? sessionVersionRaw : undefined;

    return {
      sub: payload.sub,
      role,
      lean_role,
      name,
      login_name,
      storeId,
      storeIds,
      entityIds,
      purpose,
      sessionVersion,
      iat: payload.iat,
      exp: payload.exp
    };
  } catch {
    // Any jose error (JWSSignatureVerificationFailed, JWTExpired,
    // JWTInvalid, JWSInvalid) collapses to "not authenticated".
    return null;
  }
}
