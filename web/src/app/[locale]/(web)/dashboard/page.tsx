import { getTranslations } from 'next-intl/server';
import { DashboardStats } from '@/components/app/dashboard/dashboard-stats';

export default async function DashboardPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'dashboard' });

  const dateFmt = new Intl.DateTimeFormat(locale === 'zh-CN' ? 'zh-SG' : 'en-SG', {
    dateStyle: 'full',
    timeZone: 'Asia/Singapore'
  });
  const today = dateFmt.format(new Date());

  return (
    <div className="flex flex-col gap-8 px-4 py-8 lg:px-8">
      <header className="space-y-2">
        <h1 className="font-display text-4xl italic text-foreground lg:text-5xl">
          {t('greetingNamed', { name: 'Joe' })}
        </h1>
        <p className="text-foreground-soft">
          {t('subtitle', { date: today })}
        </p>
      </header>

      <DashboardStats />
    </div>
  );
}
