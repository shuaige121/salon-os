import { getMember, MOCK_MEMBERS } from '@/lib/fixtures/members';
import { MemberDetailClient } from './member-detail-client';

/**
 * C3 member detail page. Falls back to the first fixture when the id is
 * unknown so demo URLs (`/members/anything`) stay 200 pre-backend. The real
 * page will hit `/customerRecord/detail` with 404 on miss.
 *
 * D2 follow-up: the list page is now live (`/api/members`), but the detail
 * page still needs per-member aggregates the list does not return (RFM,
 * balance, tags, points, card transactions). A `/api/members/:id` endpoint
 * is out of D2's contract surface; keeping the detail fixture intact until a
 * dedicated detail contract lands. Staff can still click through — the ids
 * on the live list won't match the fixture rows, so `getMember()` returns
 * undefined and we fall through to the first fixture row. The NewMemberDialog
 * flow still uses the fixture path for the same reason.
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
