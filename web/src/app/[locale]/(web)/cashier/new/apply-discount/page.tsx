import { getTranslations } from 'next-intl/server';
import { ApplyDiscountClient } from './apply-discount-client';

/**
 * /cashier/new/apply-discount — RSC shell.
 *
 * Cashier raises a discount request on the current order. The request is
 * routed to manager / finance / boss based on percentage thresholds from
 * fixtures/cashier/settings.ts (pos.discount_*_threshold_pct).
 *
 * Supports two modes:
 *   pct   — percentage off gross (0–100)
 *   cents — fixed dollar deduction (≤ DISCOUNT_MAX_CENTS)
 */
export default async function ApplyDiscountPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'cashier.discount' });

  return (
    <main className="mx-auto max-w-lg px-4 py-6">
      <header className="mb-6 space-y-1">
        <h1 className="font-serif text-3xl italic text-foreground">
          {t('title')}
        </h1>
        <p className="text-sm text-foreground-soft">{t('subtitle')}</p>
      </header>

      <ApplyDiscountClient locale={locale as 'zh-CN' | 'en'} />
    </main>
  );
}
