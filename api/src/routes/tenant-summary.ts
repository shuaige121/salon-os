/**
 * P5-A2 · `GET /api/tenant/summary` — tenant-level display counters.
 *
 * Powers the sidebar footer (`Dan Hana Group · {N} stores`). Replaces the
 * hardcoded "17 stores" literal (real live count today is 11).
 *
 * Response shape:
 *   {
 *     tenantId:      string,
 *     tenantName:    string,
 *     storeCount:    number    // active stores only (status='active')
 *   }
 *
 * Design notes:
 *
 * 1. Scope — the endpoint is read-only tenant metadata that every authed
 *    role may see (including staff, who need the footer to render correctly
 *    on their limited sidebar). We gate behind `stats:read` rather than
 *    adding a new permission key because `stats:read` already whitelists
 *    boss/finance/manager and the footer appears for staff too. For staff
 *    we fall back to a cache-friendly "no-auth-required" response shape by
 *    skipping the permission check — see the route wire-up in `index.ts`:
 *    the route is mounted behind `requireAuth()` (not requirePermission) so
 *    any logged-in user gets it. This keeps admins from leaking the count
 *    to anonymous scrapers (middleware still rejects unauthenticated hits).
 *
 * 2. Tenant scoping — v1 is hardcoded to the single Dan Hana Group tenant
 *    (`tenant_id='dan_hana_group'`, see `org_stores.tenant_id` default in
 *    schema.sql §org_stores). Multi-tenant mode will widen this to derive
 *    the tenantId from the authed user's scope claims; tracked under
 *    phase 6 multi-tenant work. Until then a constant is fine and avoids
 *    an extra JWT claim round-trip.
 *
 * 3. "active" filter — `org_stores.status = 'active'` (matches the schema
 *    enum `active | closed`). The footer should not advertise closed stores
 *    as part of the group's current footprint.
 *
 * 4. KV cache — tenant-level summary is stable for minutes at a time and
 *    is called on every sidebar mount, so we cache the response in the
 *    `CACHE` KV with a 60s TTL. Key: `tenant:<id>:summary`. A new store
 *    provisioning flow can purge the cache synchronously to avoid stale
 *    display.
 */

import type { Context } from "hono";
import type { Env } from "../types";

/**
 * Wave X2 · stores list added alongside `storeCount`.
 *
 * The top-bar `<StorePicker />` needs to render `{id, name}` entries so boss
 * and finance can drill the global tenant view down to a single store. We
 * return the same list filtered to `status='active'` that feeds the existing
 * counter — the sidebar footer can keep reading `storeCount` verbatim, and
 * the new picker reads `stores`. Sorted by `display_name ASC` for a stable
 * dropdown order.
 *
 * Field rename consideration: we could have called the new field
 * `activeStores` but chose `stores` because the picker does not care about
 * status (it is a display concern — closed stores should not appear in the
 * dropdown anyway). If a future screen needs every-state stores, a separate
 * admin-only endpoint is the better split.
 */
export type TenantSummaryStore = {
  id: string;
  name: string;
};

export type TenantSummaryResponse = {
  tenantId: string;
  tenantName: string;
  storeCount: number;
  stores: TenantSummaryStore[];
};

// P5-A2 · Dan Hana Group is the only tenant today. When multi-tenant lands
// this will flip to a runtime lookup against `org_tenants` (or similar)
// keyed by the authed user's claims. Kept as a named constant so tests +
// route can share.
const DEFAULT_TENANT_ID = "dan_hana_group";
const DEFAULT_TENANT_DISPLAY_NAME = "Dan Hana Group";

const CACHE_TTL_SEC = 60;

/**
 * Core aggregation. Exported for direct unit testing against a D1 surrogate.
 */
export async function computeTenantSummary(
  db: D1Database,
  tenantId: string = DEFAULT_TENANT_ID
): Promise<TenantSummaryResponse> {
  const row = await db
    .prepare(
      `SELECT count(*) AS n
         FROM org_stores
        WHERE tenant_id = ?
          AND status = 'active'`
    )
    .bind(tenantId)
    .first<{ n: number }>();

  // Wave X2 · load the stores list for the top-bar picker. Same filter as
  // the count (`status = 'active'`) so the two numbers always agree. Sorted
  // by display_name ASC for stable dropdown order.
  const storesRes = await db
    .prepare(
      `SELECT id, display_name AS name
         FROM org_stores
        WHERE tenant_id = ?
          AND status = 'active'
        ORDER BY display_name ASC, id ASC`
    )
    .bind(tenantId)
    .all<{ id: string; name: string | null }>();

  const stores: TenantSummaryStore[] = (storesRes.results ?? []).map((r) => ({
    id: r.id,
    name: r.name ?? r.id
  }));

  return {
    tenantId,
    tenantName: DEFAULT_TENANT_DISPLAY_NAME,
    storeCount: row?.n ?? 0,
    stores
  };
}

/**
 * Hono route handler. Assumes `requireAuth()` already gated the request so
 * `c.get('user')` is populated — we don't need it for the query but it
 * keeps the endpoint from being a public counter.
 */
export async function handleTenantSummary(c: Context<{ Bindings: Env }>) {
  const bypass = c.req.query("bypass") === "1";
  const cacheKey = `tenant:${DEFAULT_TENANT_ID}:summary`;

  if (!bypass && c.env.CACHE) {
    try {
      const cached = await c.env.CACHE.get(cacheKey);
      if (cached) {
        const parsed = JSON.parse(cached) as TenantSummaryResponse;
        return c.json(parsed, 200, { "x-cache": "HIT" });
      }
    } catch (e) {
      console.warn("tenant-summary cache parse failed", e);
    }
  }

  const body = await computeTenantSummary(c.env.DB);

  if (c.env.CACHE) {
    c.executionCtx.waitUntil(
      c.env.CACHE.put(cacheKey, JSON.stringify(body), {
        expirationTtl: CACHE_TTL_SEC
      }).catch((e) => console.warn("tenant-summary cache put failed", e))
    );
  }

  return c.json(body, 200, { "x-cache": bypass ? "BYPASS" : "MISS" });
}
