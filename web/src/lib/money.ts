/**
 * SGD money formatting — MASTER-PLAN §6 stores every amount as BIGINT cents.
 * Display layer does one thing: cents → "S$ 3,456.78".
 *
 * Exports are intentionally narrow: if we ever need a SGD parser it lives next
 * to these helpers (not sprinkled into page modules).
 */

const FORMATTERS: Record<string, Intl.NumberFormat> = {};

function fmtFor(locale: string): Intl.NumberFormat {
  if (!FORMATTERS[locale]) {
    FORMATTERS[locale] = new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: 'SGD',
      currencyDisplay: 'symbol',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }
  return FORMATTERS[locale]!;
}

export function formatCents(cents: number | null | undefined, locale = 'en-SG'): string {
  if (cents === null || cents === undefined || Number.isNaN(cents)) return '—';
  return fmtFor(locale).format(cents / 100);
}

/** Compact thousand-separator variant — no SGD prefix. Used in stat rows. */
export function formatCentsCompact(cents: number | null | undefined): string {
  if (cents === null || cents === undefined || Number.isNaN(cents)) return '—';
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents / 100);
  return `${sign}$${abs.toLocaleString('en-US', { maximumFractionDigits: 2, minimumFractionDigits: 2 })}`;
}
