/**
 * Money helpers · MASTER-PLAN §10.
 *
 * - Storage: cents (BIGINT equivalent; number here for UI · Worker uses string
 *   BIGINT serialisation on write).
 * - GST: tax-inclusive 9 / 109 split (SG standard).
 * - Format: `tabular-nums` + 2 decimal places; currency default SGD.
 */

const SGD_FORMATTER_ZH = new Intl.NumberFormat('zh-SG', {
  style: 'currency',
  currency: 'SGD',
  minimumFractionDigits: 2
});
const SGD_FORMATTER_EN = new Intl.NumberFormat('en-SG', {
  style: 'currency',
  currency: 'SGD',
  minimumFractionDigits: 2
});

/** Format cents as SGD string. Locale-aware, locale argument optional. */
export function formatCents(cents: number, locale: 'zh-CN' | 'en' = 'zh-CN'): string {
  const fmt = locale === 'zh-CN' ? SGD_FORMATTER_ZH : SGD_FORMATTER_EN;
  return fmt.format(cents / 100);
}

/** GST portion (cents) from tax-inclusive gross · 9 / 109. Rounds to nearest cent. */
export function gstFromGrossCents(grossCents: number): number {
  return Math.round((grossCents * 9) / 109);
}

/** Net (excluding GST) portion given tax-inclusive gross (cents). */
export function netFromGrossCents(grossCents: number): number {
  return grossCents - gstFromGrossCents(grossCents);
}

/** Parse a decimal dollar string ("12.30") into cents. Tolerant of blanks. */
export function parseDollarsToCents(input: string): number {
  const s = input.trim();
  if (!s) return 0;
  const n = Number(s);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100);
}

/** basis points → human percent ("6.00%" for 600). */
export function formatBps(bps: number): string {
  return `${(bps / 100).toFixed(2)}%`;
}
