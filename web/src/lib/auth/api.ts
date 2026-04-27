'use client';

import type { Locale, Role, Session } from '@salon-os/shared';

/**
 * Base URL for the Hono API worker.
 *
 * Production: absolute cross-subdomain URL (e.g. `https://api.salonosg.com`).
 *   Browser sends the HttpOnly `salon_os_session` cookie automatically because
 *   `AUTH_COOKIE_DOMAIN=.salonosg.com` scopes it to the apex. Middleware on
 *   the web origin reads the same cookie (same eTLD+1) and verifies the JWT.
 *
 * Dev cross-origin workaround:
 *   If Next dev (web:3000) and wrangler dev (api:8787) run on different
 *   origins, Set-Cookie from the api origin CANNOT be read by middleware on
 *   the web origin — breaking the session flow. Two supported options:
 *     (a) Set `NEXT_PUBLIC_API_BASE_URL="/api"` in `web/.env.local` so client
 *         fetches go same-origin, and rely on the dev-only rewrite in
 *         `next.config.ts` to proxy `/api/*` → `http://localhost:8787/*`.
 *     (b) Run both behind a single reverse proxy so they share an origin.
 *   See `next.config.ts` for the rewrite gated on `API_DEV_PROXY_TARGET`.
 */
const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? 'https://api.salonosg.com';

type LoginArgs = {
  login_name: string;
  password: string;
  locale: Locale;
};

type LoginOk = {
  ok: true;
  session: Session;
  name: string;
  loginName: string;
  /**
   * C8-D — when `true` the server issued a temporary session (JWT with
   * `purpose:'password-change'`) and the UI must redirect to
   * /change-password instead of /dashboard. Middleware would redirect
   * anyway, but surfacing the flag here avoids a dashboard flash.
   */
  mustChangePassword: boolean;
};

type LoginErr = {
  ok: false;
  code: string;
  message: string;
};

type ApiResponse =
  | {
      ok: true;
      /** C8-D — server signals "user still on initial 000000" */
      mustChangePassword?: boolean;
      must_change_password?: boolean;
      session: {
        userId: string;
        role: string;
        name: string;
        login_name: string;
        storeId?: string | null;
        entityIds?: string[];
      };
      user?: {
        id: string;
        login_name: string;
        display_name: string;
      };
      role?: string;
      /**
       * Raw JWT — the API still returns this in the body for backward-compat,
       * but we deliberately do NOT persist it client-side anymore. The same
       * token is delivered as an HttpOnly Set-Cookie (`salon_os_session`),
       * which is the only session mechanism middleware verifies.
       */
      token?: string;
    }
  | {
      ok: true;
      mustChangePassword?: boolean;
      must_change_password?: boolean;
      session?: undefined;
      user: {
        id: string;
        login_name: string;
        display_name: string;
      };
      role?: string;
    }
  | { ok: false; error: string };

const ERROR_COPY: Record<string, { zh: string; en: string }> = {
  BAD_INPUT: { zh: '请输入账号和密码', en: 'Please enter account and password' },
  LOGIN_NAME_AND_PASSWORD_REQUIRED: { zh: '请输入账号和密码', en: 'Please enter account and password' },
  INVALID_CREDENTIALS: { zh: '账号或密码错误', en: 'Invalid account or password' },
  INVALID_LOGIN: { zh: '账号或密码错误', en: 'Invalid account or password' },
  ACCOUNT_LOCKED: { zh: '账号已锁定 · 联系管理员', en: 'Account locked — contact admin' },
  PASSWORD_NOT_SET: { zh: '密码尚未设置 · 联系管理员', en: 'Password not set — contact admin' },
  SERVER_NOT_CONFIGURED: { zh: '服务器未就绪', en: 'Server not configured' },
  JWT_SECRET_MISSING: { zh: '服务器未就绪', en: 'Server not configured' }
};

const DEFAULT_ERROR = { zh: '登录失败 · 请稍后再试', en: 'Login failed. Try again.' };

function normalizeRole(raw: string): Role {
  const allow = new Set<Role>(['boss', 'finance', 'manager', 'staff', 'customer']);
  return allow.has(raw as Role) ? (raw as Role) : 'staff';
}

/**
 * POST /api/auth/login with credentials.
 *
 * Session persistence contract (C8-A1):
 *   - The API sets `salon_os_session=<JWT>` as HttpOnly / Secure / SameSite=Lax.
 *   - The browser stores it; middleware reads it; the client CANNOT (and does
 *     NOT need to) see the value.
 *   - We no longer mirror a marker cookie via `document.cookie`, and we no
 *     longer write `salon-os.session` / `salon-os.token` to localStorage.
 *     Previously the client-written `salon_os_session=1` marker caused
 *     middleware JWT verification to fail in dev, driving a redirect loop.
 *   - "Am I logged in" = can any authed API call succeed. Middleware redirects
 *     to /login on invalid/missing cookie, so the client never has to track
 *     auth state independently.
 */
export async function apiLogin(args: LoginArgs): Promise<LoginOk | LoginErr> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ login_name: args.login_name, password: args.password })
    });
  } catch {
    return { ok: false, code: 'NETWORK', message: args.locale === 'en' ? 'Network error' : '网络错误' };
  }

  let data: ApiResponse;
  try {
    data = (await res.json()) as ApiResponse;
  } catch {
    return { ok: false, code: 'BAD_RESPONSE', message: args.locale === 'en' ? DEFAULT_ERROR.en : DEFAULT_ERROR.zh };
  }

  if (!data.ok) {
    const copy = ERROR_COPY[data.error] ?? DEFAULT_ERROR;
    return {
      ok: false,
      code: data.error,
      message: args.locale === 'en' ? copy.en : copy.zh
    };
  }

  const rawSession = data.session ?? (
    data.user
      ? {
          userId: data.user.id,
          role: data.role ?? 'staff',
          name: data.user.display_name,
          login_name: data.user.login_name,
          storeId: null,
          entityIds: []
        }
      : null
  );
  if (!rawSession) {
    return {
      ok: false,
      code: 'BAD_RESPONSE',
      message: args.locale === 'en' ? DEFAULT_ERROR.en : DEFAULT_ERROR.zh
    };
  }

  const role = normalizeRole(rawSession.role);
  const session: Session = {
    userId: rawSession.userId,
    role,
    storeId: rawSession.storeId ?? '',
    entityIds: rawSession.entityIds ?? [],
    lang: args.locale
  };

  // No client-side cookie write (HttpOnly Set-Cookie from the API is the
  // single source of truth). No localStorage persistence of JWT or session.
  return {
    ok: true,
    session,
    name: rawSession.name,
    loginName: rawSession.login_name,
    mustChangePassword: data.mustChangePassword === true || data.must_change_password === true
  };
}

// ──────────────────────────────────────────────────────────────────────────
// C8-D — password-change + admin-reset API helpers
// ──────────────────────────────────────────────────────────────────────────

type ChangePasswordArgs = {
  currentPassword: string;
  newPassword: string;
};

type ChangePasswordOk = { ok: true };
type ChangePasswordErr = { ok: false; code: string; message: string };

const CHANGE_PW_ERROR_COPY: Record<string, { zh: string; en: string }> = {
  BAD_INPUT: { zh: '请填写完整信息', en: 'Please fill in all fields' },
  PASSWORD_CONFIRMATION_FAILED: { zh: '请填写完整信息', en: 'Please fill in all fields' },
  UNAUTHORIZED: { zh: '请重新登录', en: 'Please login again' },
  INVALID_CURRENT: { zh: '当前密码错误', en: 'Current password is incorrect' },
  CURRENT_PASSWORD_INVALID: { zh: '当前密码错误', en: 'Current password is incorrect' },
  TOO_SHORT: { zh: '新密码至少 6 位', en: 'New password must be at least 6 chars' },
  NEW_IS_INITIAL: { zh: '新密码不能是初始密码 000000', en: 'New password cannot be the initial 000000' },
  SAME_AS_CURRENT: { zh: '新密码不能与当前密码相同', en: 'New password must differ from current' },
  SERVER_NOT_CONFIGURED: { zh: '服务器未就绪', en: 'Server not configured' }
};

const CHANGE_PW_DEFAULT_ERROR = { zh: '密码修改失败，请稍后再试', en: 'Password change failed. Try again.' };

/**
 * POST /api/auth/change-password.
 *
 * Works with both full and temporary sessions (per C8-D contract).  On
 * success the server re-issues a FULL session cookie — the caller should
 * navigate to the `next` URL (from query param) or /dashboard afterwards.
 */
export async function apiChangePassword(
  args: ChangePasswordArgs,
  locale: Locale
): Promise<ChangePasswordOk | ChangePasswordErr> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}/api/auth/change-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        current_password: args.currentPassword,
        new_password: args.newPassword,
        confirm_password: args.newPassword
      })
    });
  } catch {
    return {
      ok: false,
      code: 'NETWORK',
      message: locale === 'en' ? 'Network error' : '网络错误'
    };
  }

  type ChangeResp = { ok: true } | { ok: false; error: string };
  let data: ChangeResp;
  try {
    data = (await res.json()) as ChangeResp;
  } catch {
    return {
      ok: false,
      code: 'BAD_RESPONSE',
      message: locale === 'en' ? CHANGE_PW_DEFAULT_ERROR.en : CHANGE_PW_DEFAULT_ERROR.zh
    };
  }

  if (!data.ok) {
    const copy = CHANGE_PW_ERROR_COPY[data.error] ?? CHANGE_PW_DEFAULT_ERROR;
    return {
      ok: false,
      code: data.error,
      message: locale === 'en' ? copy.en : copy.zh
    };
  }

  return { ok: true };
}

type AdminResetOk = { ok: true; resetUserId: string; initialPassword: string };
type AdminResetErr = { ok: false; code: string; message: string };

const ADMIN_RESET_ERROR_COPY: Record<string, { zh: string; en: string }> = {
  UNAUTHORIZED: { zh: '请重新登录', en: 'Please login again' },
  ROLE_FORBIDDEN: { zh: '仅限 Boss 使用', en: 'Boss-only operation' },
  CANNOT_RESET_SELF: { zh: '不能重置自己的密码 · 请使用修改密码', en: 'Cannot reset own password — use change password' },
  USER_NOT_FOUND: { zh: '用户不存在', en: 'User not found' },
  SCOPE_MISMATCH: { zh: '权限范围不符', en: 'Scope mismatch' }
};
const ADMIN_RESET_DEFAULT = { zh: '重置失败，请稍后再试', en: 'Reset failed. Try again.' };

/**
 * POST /api/users/:userId/reset-password.
 *
 * Boss-only. Resets the target user's password back to `000000` and
 * clears password_changed_at so they're forced through /change-password
 * on next login. Returns the initial password in the response body so the
 * UI can copy it into a dialog for the admin to relay to the user.
 */
export async function apiAdminResetPassword(
  targetUserId: string,
  locale: Locale
): Promise<AdminResetOk | AdminResetErr> {
  let res: Response;
  try {
    res = await fetch(
      `${API_BASE}/api/users/${encodeURIComponent(targetUserId)}/reset-password`,
      {
        method: 'POST',
        credentials: 'include'
      }
    );
  } catch {
    return { ok: false, code: 'NETWORK', message: locale === 'en' ? 'Network error' : '网络错误' };
  }

  type ResetResp =
    | AdminResetOk
    | { ok: true; temporary_password_notice?: string }
    | { ok: false; error: string };
  let data: ResetResp;
  try {
    data = (await res.json()) as ResetResp;
  } catch {
    return {
      ok: false,
      code: 'BAD_RESPONSE',
      message: locale === 'en' ? ADMIN_RESET_DEFAULT.en : ADMIN_RESET_DEFAULT.zh
    };
  }

  if (!data.ok) {
    const copy = ADMIN_RESET_ERROR_COPY[data.error] ?? ADMIN_RESET_DEFAULT;
    return {
      ok: false,
      code: data.error,
      message: locale === 'en' ? copy.en : copy.zh
    };
  }

  if ('resetUserId' in data) return data;
  return { ok: true, resetUserId: targetUserId, initialPassword: '000000' };
}

/**
 * Log out by hitting the server endpoint which emits
 * `Set-Cookie: salon_os_session=; Max-Age=0` to clear the HttpOnly cookie.
 *
 * Consumers should `await apiLogout()` before navigating, so the cleared
 * cookie is guaranteed to be committed before the next request goes out
 * and middleware sees "no cookie" → redirect to /login.
 */
export async function apiLogout(): Promise<void> {
  try {
    await fetch(`${API_BASE}/api/auth/logout`, {
      method: 'POST',
      credentials: 'include'
    });
  } catch {
    // Network error: the cookie may still be set. Caller should navigate
    // anyway — middleware will revalidate on the next request, and an
    // expired/invalid JWT will force a redirect to /login.
  }
}

type MeOk = {
  ok: true;
  session: {
    userId: string;
    role: string;
    name: string;
    login_name: string;
    /**
     * C8-B scope fields (returned by `handleMe` from JWT claims). `storeId`
     * is `null` for group-wide roles (boss / finance). `entityIds` is the
     * full set of entity ids the caller can read; empty array means "no
     * entity-scoped data" and — for boss / finance — is treated as
     * "sees all" by the rbac middleware, not as "sees none".
     */
    storeId: string | null;
    entityIds: string[];
  };
};

type MeErr = { ok: false; error: string };

/**
 * GET /api/auth/me — returns the current user's identity derived from the JWT.
 *
 * C8-A2 landed: `handleMe` now reads the HttpOnly `salon_os_session` cookie
 * first and falls back to `Authorization: Bearer <token>` for CLI callers.
 * Browsers automatically ship the cookie via `credentials: 'include'`, so
 * this helper works without the client ever touching the raw token.
 *
 * Usage: wrap in SWR/TanStack Query on pages that need the display name/role.
 * Middleware already handles the "not logged in" case with a redirect, so a
 * 401 here simply means the component should show a loading/error state.
 */
export async function fetchMe(): Promise<MeOk | MeErr> {
  try {
    const res = await fetch(`${API_BASE}/api/auth/me`, {
      method: 'GET',
      credentials: 'include'
    });
    const data = (await res.json()) as MeOk | MeErr;
    return data;
  } catch {
    return { ok: false, error: 'NETWORK' };
  }
}
