import { getTranslations } from 'next-intl/server';
import { StaffDetailLiveClient } from './staff-detail-client';

/**
 * P5-C2 · Staff detail page — live `/api/employees/:id`.
 *
 * Replaces the `getEmployeeById` fixture lookup. Any real employee id
 * (including the 29-row live set) now resolves; invalid ids surface a
 * 404 notFound page. Scope is enforced server-side — manager querying
 * another store's employee gets 403 which the client renders as
 * notFound() too (indistinguishable from UX perspective).
 *
 * We delegate the render to a client component so the SWR + auth-cookie
 * plumbing stays consistent with the other P5-C2 pages. The translation
 * namespace is loaded here at the RSC layer and handed down.
 */
export default async function StaffDetailPage({
  params
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  // We pre-load the translations on the RSC side but the client does the
  // fetch + render — this keeps the i18n warming path identical to
  // the original page.
  await getTranslations({ locale, namespace: 'staff.detail' });

  return <StaffDetailLiveClient id={id} locale={locale} />;
}
