/**
 * Salon OS · shared KV cache-key builder (D1 → D2+).
 *
 * Background:
 *   D1's stats route shipped a tiny `stats:v1:role=<role>` key that worked for
 *   the single global-summary endpoint it served. D2's QA call-out flagged
 *   that D3/D4/D5 (orders, reports, employees) will need per-store filtering
 *   plus arbitrary query-string params (date ranges, status filters, pagination),
 *   so each resource needs a cache key that:
 *
 *     - Partitions by caller role (stats visible to boss differs from manager
 *       only in scope today, but new permission tiers will land).
 *     - Partitions by scope (storeId for own_store resources, or '*' for the
 *       global scopes used by boss/finance on reports:read).
 *     - Partitions by query parameters (pagination/search/date-range) so two
 *       callers hitting different pages of the same list don't collide.
 *
 * Shape: `<resource>:v1:role=<role>:store=<scope>:params=<hash>`
 *
 *   - `resource`  — short handle per route (`stats`, `members`, `orders`...).
 *   - `v1`        — schema version so we can evict on wire-shape changes.
 *   - `role`      — caller's role from JWT; falls back to `anonymous`.
 *   - `scope`     — storeId for own_store resources, `'*'` for global (boss
 *                   sees every store; finance sees every store on reports).
 *   - `params`    — 12-hex-char of sha256 over sorted query params. Hashing
 *                   (vs. raw string) keeps the key length bounded and hides
 *                   potentially-sensitive search substrings from KV logs.
 *
 * Design notes:
 *   - Sync-only hashing via Web Crypto `SubtleCrypto.digest` is a Promise, so
 *     `makeCacheKey` is async. Callers already `await` the KV read/write so
 *     the extra await is free. When callers have no params we short-circuit
 *     to `params=none` (no hashing) to keep the hot path cheap.
 *   - Param serialization: we sort keys alphabetically and skip undefined /
 *     null / empty-string values so `?page=1` and `?page=1&q=` produce the
 *     same hash.
 *   - Booleans/numbers stringified via `String(…)` — matches URLSearchParams.
 *   - Not exported as a class; single pure function keeps it testable and
 *     dependency-free.
 */

export type CacheKeyParams = Record<
  string,
  string | number | boolean | null | undefined
>;

export interface MakeCacheKeyInput {
  /** Short resource handle, e.g. `'stats'` / `'members'` / `'orders'`. */
  resource: string;
  /**
   * Caller role from JWT (`'boss' | 'finance' | 'manager' | 'staff' | 'customer'`).
   * Unknown/anonymous callers should pass `'anonymous'` — caching with a known
   * sentinel is safer than letting `undefined` leak into the key.
   */
  role: string;
  /**
   * Scope token. For own_store resources pass the resolved storeId; for global
   * resources (boss global view, reports:read) pass `'*'`. Null → `'*'`.
   */
  scope?: string | null;
  /**
   * Optional query-string parameters that influence the response. Keys are
   * sorted before hashing so callers don't need to normalise order.
   */
  params?: CacheKeyParams;
}

/**
 * Serialize params deterministically. Undefined / null / empty strings are
 * dropped so keys don't diverge on semantically-equivalent inputs.
 */
function canonicalParams(params: CacheKeyParams | undefined): string {
  if (!params) return "";
  const pairs: Array<[string, string]> = [];
  for (const k of Object.keys(params).sort()) {
    const v = params[k];
    if (v === undefined || v === null) continue;
    const s = String(v);
    if (s.length === 0) continue;
    pairs.push([k, s]);
  }
  if (pairs.length === 0) return "";
  return pairs.map(([k, v]) => `${k}=${v}`).join("&");
}

/**
 * SHA-256 a string to a 12-char hex digest. Uses Web Crypto which is available
 * in Workers, Node ≥ 20, and modern browsers — no polyfill required.
 *
 * 12 hex chars = 48 bits ≈ 2.8 × 10^14 combinations → collision risk is
 * negligible for the ~10^4 distinct query combos a single resource could see.
 */
async function sha256Short(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const hex: string[] = [];
  const view = new Uint8Array(digest);
  for (let i = 0; i < 6; i++) {
    const b = view[i] ?? 0;
    hex.push(b.toString(16).padStart(2, "0"));
  }
  return hex.join("");
}

/**
 * Produce a stable cache key string.
 *
 * Example:
 *   makeCacheKey({ resource: 'members', role: 'manager', scope: 'store-1',
 *                  params: { q: 'joe', page: 1, limit: 20 } })
 *   → 'members:v1:role=manager:store=store-1:params=a7b2f9c1d4e8'
 */
export async function makeCacheKey(input: MakeCacheKeyInput): Promise<string> {
  const scope = input.scope && input.scope.trim().length > 0 ? input.scope : "*";
  const canonical = canonicalParams(input.params);
  const paramsPart =
    canonical.length === 0 ? "none" : await sha256Short(canonical);
  return `${input.resource}:v1:role=${input.role}:store=${scope}:params=${paramsPart}`;
}
