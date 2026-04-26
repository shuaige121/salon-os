import { getTranslations } from 'next-intl/server';
import { ApprovalsInboxClient } from './approvals-inbox-client';

/**
 * P5-B2 · /approvals — Manager / finance / boss inbox for discount approval
 * requests.
 *
 * The page is role-gated at the middleware layer (permission `discount:inbox`,
 * see api/src/lib/permissions.ts). The server handler filters rows by caller
 * role:
 *   - manager → own-store + routed_to_role='manager'
 *   - finance → routed_to_role ∈ ('finance','boss')
 *   - boss    → everything
 * so a visiting caller only ever sees rows they are authorised to decide on.
 */
export default async function ApprovalsPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'approvals' });

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-6 lg:px-8 lg:py-8">
      <header className="mb-6 space-y-1">
        <h1 className="font-display text-3xl italic text-foreground lg:text-4xl">
          {t('title')}
        </h1>
        <p className="text-sm text-foreground-soft">{t('subtitle')}</p>
      </header>

      <ApprovalsInboxClient locale={locale as 'zh-CN' | 'en'} />
    </main>
  );
}
