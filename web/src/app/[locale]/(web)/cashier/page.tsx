import { getTranslations } from 'next-intl/server';
import { CashierWorkspace } from './cashier-workspace';

/**
 * `/cashier` POS — server shell → client workspace.
 *
 * Keeping the page as an RSC so i18n metadata (title/subtitle) stays server-
 * rendered for SEO / PWA splash, while the heavy interactive logic lives in
 * the client component.
 */
export default async function CashierPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'cashier' });

  return (
    <CashierWorkspace
      locale={locale as 'zh-CN' | 'en'}
      title={t('title')}
      subtitle={t('subtitle')}
    />
  );
}
