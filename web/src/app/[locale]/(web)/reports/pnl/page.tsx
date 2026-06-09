import { getTranslations } from 'next-intl/server';
import { STAFF_FIXTURES } from '@/lib/fixtures/staff.server';
import { PnlClient } from './pnl-client';

export default async function PnlPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'reports.pnl' });

  // Build the employeeCode → hireDate map server-side from the server-only
  // roster and pass only this (non-PII) lookup to the client — the full roster
  // (with raw NRIC) never crosses the boundary.
  const hiredAtByCode: Record<string, string> = {};
  for (const e of STAFF_FIXTURES) {
    if (e.hiredAt) hiredAtByCode[e.employeeCode] = e.hiredAt;
  }

  return (
    <div className="flex flex-col gap-4">
      <section className="space-y-1">
        <h2 className="font-serif text-2xl text-foreground">{t('title')}</h2>
        <p className="text-sm text-foreground-soft">{t('subtitle')}</p>
      </section>
      <PnlClient locale={locale} hiredAtByCode={hiredAtByCode} />
    </div>
  );
}
