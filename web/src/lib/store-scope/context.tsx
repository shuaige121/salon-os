'use client';

/**
 * Wave X2 · `<StoreScopeProvider>` — global store-scope selector.
 *
 * Business rule (user-confirmed 2026-04-24):
 *   1 account = 1 tenant (enterprise). 1 tenant may have N stores (`org_stores`).
 *   The tenant switcher was removed in Polish-6c (one account is scoped to a
 *   single enterprise and cannot switch). A store switcher IS a real need for
 *   `boss` and `finance` roles only — they drill down from a global-tenant view
 *   to a single store view without navigating to a per-report filter.
 *
 *   Mechanism: the chosen `selectedStoreId` is persisted in a cookie and read
 *   by the shared `apiGet` helper so every `/api/*` call automatically carries
 *   `?storeId=<selected>` (see `web/src/lib/api/client.ts`). The backend
 *   already respects the query param on every relevant endpoint (stats /
 *   members / orders / employees / reports / reports-staff — see
 *   `api/src/routes/*.ts` + the rbac middleware's own_store scope check).
 *
 *   manager/staff have their scope locked to `scope_store_id` server-side,
 *   so even if the cookie happened to carry a foreign storeId the API would
 *   return 403 SCOPE_MISMATCH. The picker is hidden for them in the UI so
 *   the failure mode is unreachable through normal use.
 *
 * State shape:
 *   - `selectedStoreId: string | null` — null = "全部门店 / All stores" =
 *     omit `?storeId=` from outbound calls = existing boss/finance global view.
 *   - `setSelectedStoreId(next)` — updates local state AND cookie atomically
 *     so both React renders and non-React call sites (the `apiFetch` cookie
 *     read) see the same value on the next tick.
 *   - `stores: Store[]` — available stores, fed from `useTenantSummary` in
 *     the app layout. Empty array until the summary resolves.
 *   - `role: string | null` — caller role (server-derived via `getServerRole`
 *     at the layout level). Used by `<StorePicker />` to gate visibility.
 *
 * SSR + hydration:
 *   The provider reads the cookie inside a `useEffect` on client-side mount
 *   (guarded by `typeof window !== 'undefined'`). That means the very first
 *   SSR render + initial client paint see `selectedStoreId = null` regardless
 *   of the cookie value, and a second render on mount flips the state to
 *   the persisted value. The picker trigger ships a simple label switch so
 *   the hydration mismatch would show up as text going from "全部门店" to
 *   "<store name>" briefly on reload — acceptable for a top-bar dropdown
 *   and preferable to `suppressHydrationWarning` which would mask real bugs.
 *
 * Cookie shape:
 *   Name:    salon_os_selected_store_id
 *   Value:   the store id (URL-encoded) or empty string for "all stores"
 *   Path:    /
 *   Max-Age: 2592000 (30 days)
 *   SameSite: Lax
 *   (No Secure flag because dev hits http://localhost:3000 where the cookie
 *   would otherwise be silently dropped. Production sits behind HTTPS so the
 *   browser still enforces transport-layer security.)
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode
} from 'react';

export const STORE_SCOPE_COOKIE_NAME = 'salon_os_selected_store_id';
export const STORE_SCOPE_COOKIE_MAX_AGE = 60 * 60 * 24 * 30; // 30 days in seconds

/** Minimal shape the picker needs. `useTenantSummary` provides at least this. */
export interface StoreScopeStore {
  id: string;
  name: string;
}

export interface StoreScopeValue {
  /** Null → "全部门店" (all stores), omit `?storeId=` on outbound calls. */
  selectedStoreId: string | null;
  /** Updates state + cookie atomically. Call with `null` to clear. */
  setSelectedStoreId: (next: string | null) => void;
  /** Available stores for the picker. Fed by the provider's `stores` prop. */
  stores: StoreScopeStore[];
  /** Caller role — boss/finance only get the picker rendered. */
  role: string | null;
}

const StoreScopeContext = createContext<StoreScopeValue | null>(null);

/**
 * Read the selected store id from the persistence cookie. Returns null when
 * the cookie is missing / empty. Guards SSR — never touches `document`
 * outside a client-side codepath.
 *
 * Exported so the API helper (`web/src/lib/api/client.ts`) can read the same
 * value without depending on React context. Both consumers use the identical
 * cookie-name constant to stay in sync.
 */
export function readSelectedStoreIdCookie(): string | null {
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
 * Write (or clear) the selected store id cookie. `null` → clear.
 */
function writeSelectedStoreIdCookie(next: string | null): void {
  if (typeof document === 'undefined') return;
  // Clearing = Max-Age=0 so the browser drops it immediately. Setting empty
  // value would still send `salon_os_selected_store_id=` on every request,
  // which the API helper would interpret correctly (empty → skip) but leaves
  // noise in the cookie jar.
  if (next === null || next.length === 0) {
    document.cookie = `${STORE_SCOPE_COOKIE_NAME}=; Path=/; Max-Age=0; SameSite=Lax`;
    return;
  }
  const encoded = encodeURIComponent(next);
  document.cookie = `${STORE_SCOPE_COOKIE_NAME}=${encoded}; Path=/; Max-Age=${STORE_SCOPE_COOKIE_MAX_AGE}; SameSite=Lax`;
}

export interface StoreScopeProviderProps {
  /** Pre-resolved list of stores (e.g. from `useTenantSummary().data.stores`). */
  stores: StoreScopeStore[];
  /** Caller role. `null` during an unauthenticated render is fine. */
  role: string | null;
  children: ReactNode;
}

/**
 * Root provider. Wrap the app tree (inside `QueryClientProvider`) so every
 * descendant — both React-tree consumers via `useStoreScope()` and non-React
 * code that reads `document.cookie` — sees the same selection.
 */
export function StoreScopeProvider({
  stores,
  role,
  children
}: StoreScopeProviderProps) {
  // Start null so SSR and initial client paint match. The effect below flips
  // state to the cookie value on client mount (second render).
  const [selectedStoreId, setSelectedStoreIdState] = useState<string | null>(
    null
  );

  // Hydrate from cookie once on mount. We intentionally do NOT depend on
  // `stores` here — if the cookie value refers to a store that no longer
  // exists (boss switched tenants, rare) the API will return its usual
  // error; the picker will still render the id as "未知门店" fallback which
  // the user can click off.
  useEffect(() => {
    const cookieValue = readSelectedStoreIdCookie();
    if (cookieValue && cookieValue !== selectedStoreId) {
      setSelectedStoreIdState(cookieValue);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // If the role is NOT boss/finance, clear any stale cookie — the middleware
  // pins them to `scope_store_id` anyway, but leaving a stale cookie around
  // would cause a harmless extra `?storeId=` on every request (still works
  // server-side because the id must match `scope_store_id` to pass RBAC, but
  // noisy in logs). Manager/staff should always appear scopeless on the wire.
  useEffect(() => {
    if (role && role !== 'boss' && role !== 'finance') {
      if (selectedStoreId !== null) {
        setSelectedStoreIdState(null);
      }
      writeSelectedStoreIdCookie(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role]);

  const setSelectedStoreId = useCallback((next: string | null) => {
    setSelectedStoreIdState(next);
    writeSelectedStoreIdCookie(next);
  }, []);

  const value = useMemo<StoreScopeValue>(
    () => ({ selectedStoreId, setSelectedStoreId, stores, role }),
    [selectedStoreId, setSelectedStoreId, stores, role]
  );

  return (
    <StoreScopeContext.Provider value={value}>
      {children}
    </StoreScopeContext.Provider>
  );
}

/**
 * Full-context hook. Throws if called outside the provider — catches wiring
 * bugs loudly rather than silently returning defaults.
 */
export function useStoreScope(): StoreScopeValue {
  const ctx = useContext(StoreScopeContext);
  if (!ctx) {
    throw new Error(
      '[store-scope] useStoreScope() called outside <StoreScopeProvider>'
    );
  }
  return ctx;
}

/**
 * Safe read-only hook — returns the selected store id or null. Never throws;
 * returns null if there is no provider above it (useful for components that
 * might render outside the authed tree like the login page).
 */
export function useSelectedStoreId(): string | null {
  const ctx = useContext(StoreScopeContext);
  return ctx?.selectedStoreId ?? null;
}
