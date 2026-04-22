import { getMember, MOCK_MEMBERS } from '@/lib/fixtures/members';
import { MemberDetailClient } from './member-detail-client';

/**
 * C3 member detail page. Falls back to the first fixture when the id is
 * unknown so demo URLs (`/members/anything`) stay 200 pre-backend. The real
 * page will hit `/customerRecord/detail` with 404 on miss.
 */
export default async function MemberDetailPage({
  params
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  const member = getMember(id) ?? MOCK_MEMBERS[0];
  if (!member) {
    // Empty fixture would be a build-time error; satisfy TS.
    throw new Error('No members in fixture — seed web/src/lib/fixtures/members.ts');
  }
  return <MemberDetailClient member={member} locale={locale} />;
}
