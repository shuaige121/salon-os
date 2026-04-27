'use client';

/**
 * Salon OS · root client providers (D1).
 *
 * QueryClientProvider lives ABOVE the locale boundary so the cache survives
 * client-side locale swaps (users toggle zh-CN ↔ en-SG) without refetching
 * every card. We create the client lazily with `useState` so StrictMode's
 * dev double-invoke doesn't produce two clients and drop the cache on first
 * paint.
 *
 * Defaults (picked for the dashboard/bills/reports pages that D1-D5 will ship):
 *   - staleTime: 30s — matches the server-side 60s KV cache on /api/stats;
 *     a 30s client stale window avoids back-to-back fetches during a normal
 *     navigation burst but still lets users see fresh numbers after a minute.
 *   - refetchOnWindowFocus: false — the sales floor has the dashboard open
 *     on a wall-mounted tablet for hours. Refocus-refetch churn would waste
 *     D1 reads without telling the staff anything new.
 *   - retry: 1 — one quick retry on transient 5xx; a second failure shows
 *     the error state so the user can manually retry instead of spinning.
 *
 * Devtools are gated behind NODE_ENV to keep the production bundle slim.
 */

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';

export function AppProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            gcTime: 5 * 60_000,
            refetchOnWindowFocus: false,
            retry: 1
          },
          mutations: {
            retry: 0
          }
        }
      })
  );

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
