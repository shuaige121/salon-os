import { getTranslations } from 'next-intl/server';
import { CpfClient } from './cpf-client';

export default async function CpfPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'reports.compliance' });
  return (
    <div className="space-y-2">
      <h2 className="text-xl font-semibold text-foreground">{t('cpf.title')}</h2>
      <p className="text-sm text-foreground-soft">{t('cpf.subtitle')}</p>
      <CpfClient locale={locale} />
    </div>
  );
}
