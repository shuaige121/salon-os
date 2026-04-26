'use client';

/**
 * Wave X2 · Client-side shell that wires `<StoreScopeProvider>` to live data.
 *
 * The `(web)/layout.tsx` is a server component so it can call
 * `getServerRole()` and resolve the role at render time; but the provider
 * itself has to be a client component (it manages state + cookies + React
 * context). This shell bridges the gap: the server layout resolves the role
 * via `getServerRole()` + passes it in as a prop, and this client shell reads
 * the tenant summary via `useTenantSummary()` so the stores list is live and
 * auto-updates when `/api/tenant/summary` revalidates.
 *
 * Why not call `useTenantSummary()` directly in the layout? The layout is a
 * server component and `useTenantSummary()` is a React hook — they can't
 * coexist. We could have passed a pre-fetched stores array from the server
 * layout using `getServerSession()` + a direct DB call, but routing every
 * request through a layout-level DB read would be wasteful and would break
 * the existing KV-cached `/api/tenant/summary` flow. The hook sits in the
 * same client context every other page consumes, so we get the cache for
 * free.
 *
 * Hydration:
 *   - First SSR render: provider sees `stores=[]` + the server-forwarded
 *     role. Picker stays gated by role (boss/finance only) but would render
 *     as "全部门店" because `selectedStoreId` starts null and stores is empty.
 *   - Client mount: effect in the provider reads the cookie; the hook
 *     resolves `/api/tenant/summary` and feeds the stores list. A short
 *     flash of "全部门店" before the live label arrives is acceptable.
 */

import type { ReactNode } from 'react';
import { useTenantSummary } from '@/hooks/use-tenant-summary';
import {
  StoreScopeProvider,
  type StoreScopeStore
} from '@/lib/store-scope/context';

export interface StoreScopeShellProps {
  role: string | null;
  children: ReactNode;
}

export function StoreScopeShell({ role, children }: StoreScopeShellProps) {
  // `useTenantSummary` is already mounted by the topbar/sidebar footer, so
  // this is a cache hit in the common case — no extra network round-trip.
  const tenantSummary = useTenantSummary();
  const stores: StoreScopeStore[] = tenantSummary.data?.stores ?? [];

  return (
    <StoreScopeProvider stores={stores} role={role}>
      {children}
    </StoreScopeProvider>
  );
}
