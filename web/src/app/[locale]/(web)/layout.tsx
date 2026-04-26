import { Sidebar } from '@/components/app/sidebar';
import { TopBar } from '@/components/app/topbar';
import { getServerRole } from '@/lib/auth/server-session';
import { StoreScopeShell } from '@/lib/store-scope/shell';

/**
 * Desktop / tablet shell: fixed sidebar (>= lg) + sticky top bar + content
 * surface. The sidebar becomes a Sheet (drawer) below lg — see MobileNav.
 *
 * Wave X2 · Wrapped in `<StoreScopeShell role={...}>` so the top-bar store
 * picker + the global `apiFetch` cookie-read have a shared source of truth
 * for `selectedStoreId`. `getServerRole()` reads the middleware-forwarded
 * `x-user-role` header so we can pre-gate the picker server-side — that way
 * manager/staff never even hydrate the provider with a picker-relevant role,
 * and the provider clears any stale cookie defensively.
 *
 * The shell sits INSIDE any QueryClientProvider (mounted by `AppProviders`
 * one level up at `[locale]/layout.tsx`), which is a hard requirement —
 * `<StoreScopeShell>` calls `useTenantSummary()` which in turn calls
 * `useQuery()`.
 */
export default async function WebLayout({ children }: { children: React.ReactNode }) {
  const role = await getServerRole();
  return (
    <StoreScopeShell role={role}>
      <div className="flex min-h-screen w-full bg-background">
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <TopBar />
          <main className="flex-1 overflow-x-hidden">{children}</main>
        </div>
      </div>
    </StoreScopeShell>
  );
}
