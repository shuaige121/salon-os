import { defineRouting } from 'next-intl/routing';

/**
 * Locale scope — narrowed 2026-04-22 from zh/en/ms/ta to **zh/en only**
 * (Dan Hana employee pool doesn't need ms/ta). Revisit when we white-label to
 * mrrj's broader customer base.
 */
export const routing = defineRouting({
  locales: ['zh-CN', 'en'],
  defaultLocale: 'zh-CN',
  localePrefix: 'always'
});

export type AppLocale = (typeof routing.locales)[number];
