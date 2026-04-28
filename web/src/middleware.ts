import createIntlMiddleware from 'next-intl/middleware';
import { NextResponse, type NextRequest } from 'next/server';
import { routing } from './i18n/routing';
import { SESSION_COOKIE } from './lib/auth/session-cookie';
import { verifyJwt } from './lib/auth/verify-jwt';
import { PERMISSIONS, type PermissionKey } from './lib/permissions';

const intlMiddleware = createIntlMiddleware(routing);

/**
 * Routes that should NOT trigger the auth redirect even when no valid
 * session cookie is present. All are public by design:
 *   /[locale]/login            — the form itself
 *   /[locale]/c/*              — customer self-service
 *   /[locale]/demo             — design QA page (A2-A5 reference)
 *   /[locale]/403              — permission-denied landing (Wave X3)
 *   /_next/*, /favicon.ico, /manifest.json, /icon-*.png, /sw.js — assets
 */
const PUBLIC_SEGMENTS = ['/login', '/c', '/demo', '/403', '/system-paused'];
const PRODUCTION_BUSINESS_LOCK = process.env.APP_ENV === 'production';
const PRODUCTION_LOCK_ALLOWED_SEGMENTS = ['/login', '/change-password', '/system-paused', '/403'];

/**
 * Wave X3 · route-level PII / admin guards (2026-04-24).
 *
 * ───────────────────────────────────────────────────────────────────────────
 * Walker evidence: yuangong (staff) could reach `/zh-CN/wa/history` by typing
 * the URL and read the full WhatsApp conversation log (phone numbers +
 * message bodies). Staff already get force-redirected off `/dashboard`, but
 * the rest of the app shell had no route-level guard — pages only 403'd the
 * backend fetch, which is too late for a PII-leak route that renders from a
 * fixture anyway.
 *
 * Fix: match the requested URL against this map BEFORE the page renders. If
 * the authenticated user's role isn't in the permission's allowlist, redirect
 * to `/<locale>/403` with the reason baked into the query string. Order
 * matters — first match wins. Use the most specific prefix first.
 *
 *   /**\/wa/**       → `wa.read`        (boss / finance / manager)
 *   /**\/admin/**    → `admin.access`   (boss / finance)
 *   /**\/settings/** → `settings.view`  (boss / finance / manager)
 *
 * Reports and dashboard are NOT listed here on purpose:
 *   · `/reports/**` is already gated by `reports/layout.tsx`'s
 *     <PermissionGuard required="reports.read">. Duplicating it in the
 *     middleware would just double-deny without adding safety.
 *   · `/dashboard` is role-aware at the page level (staff sees StaffHome,
 *     others see StatsGrid) — not a deny.
 *
 * The paths use the locale-stripped form (we strip `/zh-CN` etc first) and
 * are anchored with leading `/` so `/wallet` doesn't accidentally match
 * `/wa`. Trailing wildcard is implicit — any sub-path matches.
 * ───────────────────────────────────────────────────────────────────────────
 */
interface ProtectedRoute {
  /** bare path prefix (post locale strip), e.g. `/wa`, `/admin`, `/settings` */
  prefix: string;
  /** permission key from `lib/permissions.ts` */
  permission: PermissionKey;
}

const PROTECTED_ROUTES: readonly ProtectedRoute[] = [
  { prefix: '/wa', permission: 'wa.read' },
  { prefix: '/admin', permission: 'admin.access' },
  { prefix: '/settings', permission: 'settings.view' }
] as const;

/**
 * True iff `bare` starts with `prefix` AND the next char (if any) is `/` or
 * end-of-string. Prevents `/walletpaper` from matching `/wa`.
 */
function matchesPrefix(bare: string, prefix: string): boolean {
  if (bare === prefix) return true;
  return bare.startsWith(`${prefix}/`);
}

/**
 * Returns the first matching protected route, or null if the path is not
 * guarded. Pure — trivially unit-testable.
 */
function findProtectedRoute(barePath: string): ProtectedRoute | null {
  for (const route of PROTECTED_ROUTES) {
    if (matchesPrefix(barePath, route.prefix)) return route;
  }
  return null;
}

/**
 * True iff `role` appears in the permission entry's allowlist.
 * boss bypass is NOT applied here — we check the literal allowlist the same
 * way the API's rbac middleware does, because some permission keys (e.g.
 * `admin.access`) deliberately exclude even boss-equivalent pseudo-roles.
 * The canonical PERMISSIONS map already includes boss in every key that
 * boss should reach, so literal-match is safe.
 */
function roleHasPermission(role: string, permission: PermissionKey): boolean {
  const entry = PERMISSIONS[permission];
  return (entry.roles as readonly string[]).includes(role);
}

/**
 * C8-D · routes that a temp-session user (purpose='password-change') is
 * allowed to reach without being force-redirected to /change-password.
 * Covers the change-password form itself (obviously) plus /logout so they
 * can bail out and re-login, plus /login in case they hit /login again
 * while holding a temp cookie.
 */
const PASSWORD_CHANGE_ALLOWED_SEGMENTS = ['/change-password', '/logout', '/login'];

function stripLocale(pathname: string): string {
  for (const locale of routing.locales) {
    if (pathname === `/${locale}`) return '/';
    if (pathname.startsWith(`/${locale}/`)) return pathname.slice(locale.length + 1);
  }
  return pathname;
}

function isPublic(pathname: string): boolean {
  const bare = stripLocale(pathname);
  if (bare === '/' || bare === '') return true;
  return PUBLIC_SEGMENTS.some((seg) => bare === seg || bare.startsWith(`${seg}/`));
}

function isProductionLockAllowed(pathname: string): boolean {
  const bare = stripLocale(pathname);
  return PRODUCTION_LOCK_ALLOWED_SEGMENTS.some(
    (seg) => bare === seg || bare.startsWith(`${seg}/`)
  );
}

function redirectToSystemPaused(request: NextRequest, locale: string): NextResponse {
  const target = new URL(`/${locale}/system-paused`, request.url);
  const { pathname, search } = request.nextUrl;
  if (pathname && pathname !== `/${locale}/system-paused`) {
    target.searchParams.set('from', pathname + search);
  }
  return NextResponse.redirect(target);
}

/**
 * C8-D — is this route reachable while holding a temp-session cookie?
 * Pure-function so tests can exercise it directly.
 */
function isPasswordChangeAllowed(pathname: string): boolean {
  const bare = stripLocale(pathname);
  return PASSWORD_CHANGE_ALLOWED_SEGMENTS.some(
    (seg) => bare === seg || bare.startsWith(`${seg}/`)
  );
}

/**
 * Redirect to /change-password. Used when a temp-session (purpose=
 * 'password-change') user tries to reach a protected route. Preserves the
 * `next` query param so they land on the originally-requested page after
 * completing the change.
 */
function redirectToChangePassword(
  request: NextRequest,
  locale: string
): NextResponse {
  const { pathname, search } = request.nextUrl;
  const target = new URL(`/${locale}/change-password`, request.url);
  if (!pathname.endsWith('/change-password')) {
    target.searchParams.set('next', pathname + search);
  }
  return NextResponse.redirect(target);
}

function resolveLocale(pathname: string): string {
  const match = routing.locales.find(
    (l) => pathname === `/${l}` || pathname.startsWith(`/${l}/`)
  );
  return match ?? routing.defaultLocale;
}

function redirectToLogin(
  request: NextRequest,
  locale: string,
  reason: 'auth' | 'expired'
): NextResponse {
  const { pathname, search } = request.nextUrl;
  const loginUrl = new URL(`/${locale}/login`, request.url);
  if (pathname !== `/${locale}/login`) {
    loginUrl.searchParams.set('next', pathname + search);
  }
  loginUrl.searchParams.set('reason', reason);
  return NextResponse.redirect(loginUrl);
}

/**
 * Wave X3 · redirect to `/<locale>/403` when a route-level permission check
 * denies. We pass the permission key in `?reason=` so the landing page can
 * render a helpful "<label> 权限不足" message without having to re-derive
 * what failed. The original path is preserved in `?from=` so the page can
 * offer a "go back" link.
 */
function redirectToForbidden(
  request: NextRequest,
  locale: string,
  permission: string
): NextResponse {
  const { pathname } = request.nextUrl;
  const target = new URL(`/${locale}/403`, request.url);
  target.searchParams.set('reason', permission);
  if (pathname) target.searchParams.set('from', pathname);
  return NextResponse.redirect(target);
}

export default async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // 1. Let next-intl resolve locale + rewrite first.
  const intlResponse = intlMiddleware(request);
  const locale = resolveLocale(pathname);

  // Production stop-line: do not expose fixture/mock business pages on the
  // public domain while data and API contracts are still being cleaned.
  if (PRODUCTION_BUSINESS_LOCK && !isProductionLockAllowed(pathname)) {
    return redirectToSystemPaused(request, locale);
  }

  // 2. Public routes skip auth entirely.
  if (isPublic(pathname)) {
    return intlResponse;
  }

  // 3. C8-A real JWT gate. The cookie value IS the JWT (previously a marker
  //    "1"). Verify signature + expiry with `JWT_SECRET` (server-side only —
  //    NEVER prefix with NEXT_PUBLIC_*).
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const secret = process.env.JWT_SECRET;

  if (!secret) {
    // Mis-configured deployment — treat like no auth to avoid silent bypass.
    return redirectToLogin(request, locale, 'auth');
  }
  if (!token) {
    return redirectToLogin(request, locale, 'auth');
  }

  const payload = await verifyJwt(token, secret);
  if (!payload) {
    return redirectToLogin(request, locale, 'expired');
  }

  // C8-D — temp-session users (purpose='password-change') are forced
  // into the /change-password flow. Only /change-password, /login, and
  // /logout are reachable; everything else redirects to the change page.
  // We still inject identity headers below so the change-password page
  // can introspect the user if it wants, but gated routes are blocked
  // at the edge here.
  if (payload.purpose === 'password-change' && !isPasswordChangeAllowed(pathname)) {
    return redirectToChangePassword(request, locale);
  }

  // Wave X3 · route-level RBAC gate — redirect to /403 BEFORE the page
  // renders, not after the client-side fetch surfaces a 403 error card.
  // The previous pre-Wave-X3 flow let e.g. `/zh-CN/wa/history` render fully
  // for a staff user because the fixture data rendering never hit the API.
  // Walker evidence flagged this as a PII leak (phone numbers + message
  // bodies visible to anyone logged in who knew the URL).
  //
  // Match the locale-stripped path against the PROTECTED_ROUTES table.
  // `findProtectedRoute` returns the first prefix match; if the user's
  // role isn't in the permission's allowlist, redirect to the friendly
  // 403 page with `?reason=<permission-key>&from=<original-path>`.
  {
    const bare = stripLocale(pathname);
    const protectedRoute = findProtectedRoute(bare);
    if (protectedRoute) {
      if (!roleHasPermission(payload.role, protectedRoute.permission)) {
        return redirectToForbidden(request, locale, protectedRoute.permission);
      }
    }
  }

  // 4. Inject identity headers for downstream layouts / RSC / route handlers.
  //    C8-B expands the scope set:
  //      - `x-user-id`           — user id (JWT `sub`)
  //      - `x-user-role`         — single role id
  //      - `x-user-store-id`     — primary store (empty string if global)
  //      - `x-user-entity-ids`   — comma-separated entity ids the user can read
  //      - `x-user-scope`        — legacy, kept for back-compat with UI code
  //                                that was wired pre-C8-B. New consumers
  //                                should read the dedicated headers.
  //    P5-A2 adds:
  //      - `x-user-name`         — display name (sys_users.display_name or
  //                                login_name fallback). RSC pages read this
  //                                via `getServerSession()` to kill the
  //                                hardcoded "Joe" greeting on the dashboard.
  //                                Values may contain Chinese characters, so
  //                                we URI-encode to keep the header ASCII-safe.
  //
  //    Copy existing intl response headers (they carry the locale rewrite)
  //    into our new Response, or forward request headers when intl returned
  //    a pass-through.
  const storeHeader = payload.storeId ?? '';
  const entityIdsHeader = payload.entityIds.join(',');
  const scopeSummary = `role:${payload.role};store:${storeHeader};entities:${entityIdsHeader}`;
  // P5-A2 — encode to avoid header byte-value restrictions (Chinese display
  // names are common in our tenants). Consumers decode via decodeURIComponent.
  const nameHeader = payload.name ? encodeURIComponent(payload.name) : '';

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-user-id', payload.sub);
  requestHeaders.set('x-user-role', payload.role);
  requestHeaders.set('x-user-store-id', storeHeader);
  requestHeaders.set('x-user-entity-ids', entityIdsHeader);
  requestHeaders.set('x-user-scope', scopeSummary);
  if (nameHeader) requestHeaders.set('x-user-name', nameHeader);
  // C8-D — propagate purpose so API-side rbac middleware can also reject
  // temp-session users on routes other than password-change.
  if (payload.purpose) {
    requestHeaders.set('x-user-purpose', payload.purpose);
  }

  // Preserve intl's rewrite/redirect. `next-intl`'s middleware returns either
  // a rewrite Response or NextResponse.next() — in both cases we need to
  // forward our identity headers. Copy them onto the response.
  intlResponse.headers.set('x-user-id', payload.sub);
  intlResponse.headers.set('x-user-role', payload.role);
  intlResponse.headers.set('x-user-store-id', storeHeader);
  intlResponse.headers.set('x-user-entity-ids', entityIdsHeader);
  intlResponse.headers.set('x-user-scope', scopeSummary);
  if (nameHeader) intlResponse.headers.set('x-user-name', nameHeader);
  if (payload.purpose) {
    intlResponse.headers.set('x-user-purpose', payload.purpose);
  }

  return intlResponse;
}

export const config = {
  // Match everything except static assets, service worker, favicon, and the
  // manifest/icons. Keep this in sync with the PWA asset list in public/.
  matcher: [
    '/((?!_next|api|favicon\\.ico|manifest\\.json|sw\\.js|workbox-.*|icon-.*|apple-touch-icon.*|robots\\.txt).*)'
  ]
};
