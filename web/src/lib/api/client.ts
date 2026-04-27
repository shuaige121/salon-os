/**
 * Salon OS · web → API client helper (D1, C8-A3).
 *
 * Thin typed fetch wrapper shared by D1-D5 hooks. Chosen over re-introducing
 * the full auth/api.ts pattern because:
 *
 *   - D1-D5 just need a uniform "GET a JSON resource, throw on !2xx" path.
 *   - We want credentials: 'include' by default so the `salon_os_session`
 *     cookie rides along (that cookie IS the real JWT now — C8-A).
 *
 * Auth source of truth (post C8-A3):
 *   The HttpOnly `salon_os_session` cookie is the SOLE session mechanism.
 *   Pre-C8-A3 this wrapper also read a `salon-os.token` bearer from
 *   localStorage as a cross-origin fallback, but C8-A1 removed the write
 *   path — so the read always returned null and became dead weight. Removed
 *   in C8-A3 to guarantee no part of the stack silently depends on a value
 *   that never gets set.
 *
 *   Cross-origin dev flows (web:3000 ↔ api:8787) now rely on the Next dev
 *   rewrite (`API_DEV_PROXY_TARGET`) documented in `auth/api.ts`. CLI replay
 *   callers pass `Authorization: Bearer …` explicitly via `init.headers`.
 *
 * Errors surface as `ApiError`, which carries status + parsed-body for
 * callers that want to branch on `401` vs. `403` vs. generic failure. Hooks
 * should let React Query's `error` state render a retryable message.
 *
 * Not a class-based HTTP client — keep this file boring so D2-D5 can drop in
 * `apiGet<MembersListResponse>('/api/members?page=1')` without ceremony.
 */

const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? 'https://api.salonosg.com';

/**
 * Wave X2 · global store-scope injection.
 *
 * Reads the `salon_os_selected_store_id` cookie (written by
 * `<StoreScopeProvider>` in `web/src/lib/store-scope/context.tsx`) and
 * appends `?storeId=<value>` to every outbound `/api/*` call. This lets
 * boss/finance pick a store from the top-bar dropdown and have EVERY data
 * hook re-scope without per-hook wiring.
 *
 * The cookie read is bypassed on the server (SSR) because `document` is
 * unavailable; API calls from RSC should continue to rely on server-session
 * scope derived from the middleware-forwarded `x-user-*` headers.
 *
 * Exempt paths — see EXEMPT_STOREID_PATH_PREFIXES below. These are endpoints
 * where store-scope is either meaningless (auth/me, logout) or explicitly
 * tenant-wide (tenant/summary). Injecting `?storeId=` on those either makes
 * no difference or actively breaks the contract.
 */
const STORE_SCOPE_COOKIE_NAME = 'salon_os_selected_store_id';

/** Prefix match — any url whose path component starts with one of these skips injection. */
const EXEMPT_STOREID_PATH_PREFIXES: readonly string[] = [
  '/api/auth/',
  '/api/tenant/summary',
  '/api/health',
  // Auth endpoints that still live under /auth/ (not /api/auth/) — handled
  // there too so direct Bearer-based CLI calls don't accidentally pick up
  // a browser cookie that happens to be laying around.
  '/auth/'
];

/**
 * Read the selected store id from the cookie. SSR-safe: returns null when
 * `document` is unavailable. Kept in sync with
 * `web/src/lib/store-scope/context.tsx::readSelectedStoreIdCookie` — any edit
 * to the cookie parsing rules must hit both files.
 */
function readSelectedStoreIdCookie(): string | null {
  if (typeof document === 'undefined') return null;
  const raw = document.cookie;
  if (!raw) return null;
  const parts = raw.split(';');
  for (const part of parts) {
    const eq = part.indexOf('=');
    if (eq < 0) continue;
    const name = part.slice(0, eq).trim();
    if (name !== STORE_SCOPE_COOKIE_NAME) continue;
    const value = part.slice(eq + 1).trim();
    if (!value) return null;
    try {
      const decoded = decodeURIComponent(value);
      return decoded.length > 0 ? decoded : null;
    } catch {
      return value.length > 0 ? value : null;
    }
  }
  return null;
}

/**
 * Given a resolved absolute URL, return the same URL with `storeId=<value>`
 * injected into the query string. If the URL already carries a `storeId`
 * parameter (hook passed one explicitly via `apiGet({ params: { storeId }})`),
 * the existing value wins — caller intent is strictly more specific than the
 * cookie default. Exempt paths (see EXEMPT_STOREID_PATH_PREFIXES) are left
 * untouched.
 */
function maybeInjectStoreId(resolvedUrl: string): string {
  const storeId = readSelectedStoreIdCookie();
  if (!storeId) return resolvedUrl;

  let parsed: URL;
  try {
    parsed = new URL(resolvedUrl);
  } catch {
    // Should never happen — we always call with an already-resolved absolute
    // URL — but if it does, the safest behaviour is to not mangle the string.
    return resolvedUrl;
  }

  // Exempt-path probe — use pathname (strips query / hash).
  for (const prefix of EXEMPT_STOREID_PATH_PREFIXES) {
    if (parsed.pathname.startsWith(prefix)) return resolvedUrl;
  }

  // Don't stomp on a caller-provided explicit storeId.
  if (parsed.searchParams.has('storeId')) return resolvedUrl;

  parsed.searchParams.set('storeId', storeId);
  return parsed.toString();
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly body: unknown;

  constructor(status: number, message: string, body: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.body = body;
  }
}

/**
 * Core fetch wrapper. Accepts either an absolute URL or a path (prefixed
 * with `/`) — paths are resolved against `API_BASE`.
 */
export async function apiFetch<T>(
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const baseUrl = path.startsWith('http') ? path : `${API_BASE}${path}`;
  // Wave X2 · inject `?storeId=<cookie>` globally. See maybeInjectStoreId()
  // above for the exempt-path allowlist and interaction with caller-supplied
  // params. The injection is a no-op if there's no cookie (e.g. manager/staff
  // roles have the cookie cleared by StoreScopeProvider on mount).
  const url = maybeInjectStoreId(baseUrl);

  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, {
    credentials: 'include',
    ...init,
    headers
  });

  if (!res.ok) {
    // Parse the error body best-effort. Errors from our API are `{ok:false, error}`.
    let body: unknown = null;
    try {
      body = await res.json();
    } catch {
      try {
        body = await res.text();
      } catch {
        /* give up */
      }
    }
    const msg =
      (typeof body === 'object' && body !== null && 'error' in body
        ? String((body as { error: unknown }).error)
        : null) ?? res.statusText ?? `HTTP ${res.status}`;
    throw new ApiError(res.status, msg, body);
  }

  // Some endpoints return 204 No Content; return undefined in that case.
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

/**
 * Params accepted by the extended `apiGet` signature. `undefined`/`null` entries
 * are skipped entirely so callers can build a params bag unconditionally:
 *
 *   apiGet('/api/members', { params: { q: search || undefined, page } })
 */
export type ApiGetParams = Record<
  string,
  string | number | boolean | undefined | null
>;

export interface ApiGetOptions {
  /** Query-string params. `undefined`/`null` entries are dropped. */
  params?: ApiGetParams;
  /** Passed through to the underlying fetch call. */
  init?: RequestInit;
}

/**
 * Build a query-string from a params bag. Boolean/number values are stringified
 * via `URLSearchParams`'s default behaviour. Undefined/null entries are
 * silently dropped so callers don't need pre-filtering.
 */
function serializeParams(params: ApiGetParams | undefined): string {
  if (!params) return '';
  const usp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null) continue;
    usp.append(k, String(v));
  }
  const s = usp.toString();
  return s.length > 0 ? `?${s}` : '';
}

/**
 * Convenience GET. Two signatures for backward compat with D1's `use-stats.ts`:
 *
 *   1. Legacy (D1):   `apiGet<T>('/api/stats')`
 *                     `apiGet<T>('/api/stats', { signal })`   // RequestInit
 *   2. Extended (D2+): `apiGet<T>('/api/members', { params: { q, page }, init })`
 *
 * We disambiguate by shape: if the 2nd arg has `params` or `init`, it's the new
 * options object; otherwise it's a legacy `RequestInit` (which would never carry
 * an ambient `params` key). No-arg still works — most hooks go that route.
 *
 * D3/D4/D5 should always use option (2) even when they don't have params yet,
 * so we keep a uniform shape across hooks.
 */
export function apiGet<T>(path: string): Promise<T>;
export function apiGet<T>(path: string, opts: ApiGetOptions): Promise<T>;
export function apiGet<T>(path: string, init: RequestInit): Promise<T>;
export function apiGet<T>(
  path: string,
  second?: ApiGetOptions | RequestInit
): Promise<T> {
  if (!second) {
    return apiFetch<T>(path, { method: 'GET' });
  }
  // Narrow: the extended options object carries `params`/`init` — neither is a
  // `RequestInit` field, so their presence is unambiguous.
  if ('params' in second || 'init' in second) {
    const opts = second as ApiGetOptions;
    const qs = serializeParams(opts.params);
    return apiFetch<T>(`${path}${qs}`, { ...(opts.init ?? {}), method: 'GET' });
  }
  // Fall-through: legacy `RequestInit`.
  return apiFetch<T>(path, { ...(second as RequestInit), method: 'GET' });
}
