/**
 * Salon OS · Bill detail page — P5-C3 live D1 wire-up.
 *
 * Pre-P5-C3: this page rendered directly from the 500-row seeded fixture
 * lookup. Every click on a real order from `/bills` returned undefined
 * (fixture SN = `Z*`, live SN = `X*`), so the page always rendered
 * "未找到该订单". Refund button (P5-B1) was unreachable. 4/4 ops personas
 * flagged this as BLOCKING.
 *
 * Post-P5-C3: this file is now a thin RSC shell. It only unwraps the
 * `params` promise (Next.js 15 convention) and hands off to
 * `BillDetailClient`, which runs `useOrderDetail(sn)` via TanStack Query
 * and renders the loading / 404 / 403 / success states. Server-side fetch
 * was avoided intentionally — `apiFetch` relies on the browser cookie path
 * and the web stack has no existing RSC-level API helper, so keeping the
 * detail view client-driven matches the pattern already used by
 * `BillsClient` for the list page.
 *
 * The fixture module stays untouched (CLAUDE.md "no premature deletion"):
 * the seeded Order array and type exports remain in the fixtures folder
 * for Storybook / Playwright fallback paths and the `/m/cashier` mock POS.
 * This file simply no longer imports from there.
 */

import { BillDetailClient } from './bill-detail-client';

export default async function BillDetailPage({
  params
}: {
  params: Promise<{ locale: string; sn: string }>;
}) {
  const { locale, sn } = await params;
  return <BillDetailClient sn={sn} locale={locale} />;
}
