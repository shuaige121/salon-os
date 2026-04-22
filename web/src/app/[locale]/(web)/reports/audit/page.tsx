import { getTranslations } from 'next-intl/server';
import { AuditClient } from './audit-client';

export default async function AuditPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'reports.audit' });
  return (
    <div className="flex flex-col gap-4">
      <section className="space-y-1">
        <h2 className="font-serif text-2xl text-foreground">{t('title')}</h2>
        <p className="text-sm text-foreground-soft">{t('subtitle')}</p>
      </section>
      <AuditClient locale={locale} />
    </div>
  );
}
