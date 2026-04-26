/**
 * P5-A2 · Tenant-summary API helpers (`GET /api/tenant/summary`).
 *
 * Powers the sidebar footer live — replaces the hardcoded "Dan Hana Group ·
 * 17 stores" literal. Shape mirrors `api/src/routes/tenant-summary.ts`.
 */

import { apiGet } from './client';

/**
 * Wave X2 · added `stores` list to feed the top-bar `<StorePicker />`.
 * Server-side shape: `{id, name}` per active store. Empty array when the
 * tenant has no active stores (edge case — test env). The sidebar footer
 * keeps using `storeCount`; the picker uses `stores`.
 */
export interface TenantSummaryStore {
  id: string;
  name: string;
}

export interface TenantSummary {
  tenantId: string;
  tenantName: string;
  storeCount: number;
  /**
   * Active stores in this tenant, sorted by display_name ASC. Empty array
   * allowed (e.g. freshly-provisioned tenant). Consumers: `<StorePicker />`
   * in the top bar; any future dashboard that needs a store dropdown.
   */
  stores: TenantSummaryStore[];
}

export const TENANT_SUMMARY_QUERY_KEY = ['tenant', 'summary'] as const;

export async function fetchTenantSummary(): Promise<TenantSummary> {
  return apiGet<TenantSummary>('/api/tenant/summary');
}
