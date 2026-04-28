import { MemberDetailClient } from './member-detail-client';

export default async function MemberDetailPage({
  params
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  return <MemberDetailClient id={id} locale={locale} />;
}
