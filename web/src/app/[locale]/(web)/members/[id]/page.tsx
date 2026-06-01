import { MemberDetailClient } from './member-detail-client';

/**
 * Member detail page (P0-6 · de-mock).
 *
 * Pre-P0-6 this page fell back to `MOCK_MEMBERS[0]` for unknown ids so every
 * `/members/<id>` URL rendered fabricated balance / points / tags / card
 * transactions (audit P0-6: "余额/积分/标签/储值卡流水/消费单全部 MOCK").
 *
 * Now a thin RSC shell: it only unwraps the Next 15 `params` promise and hands
 * the real customer id to `MemberDetailClient`, which fetches
 * `GET /api/customers/:id` via `useCustomerDetail` (TanStack Query). Missing
 * ids render the real 404 card; fields the backend does not compute (RFM /
 * loyalty points / tags) render an empty state instead of mock values. This
 * mirrors the client-driven pattern already used by the bills detail page.
 */
export default async function MemberDetailPage({
  params
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  return <MemberDetailClient memberId={id} locale={locale} />;
}
