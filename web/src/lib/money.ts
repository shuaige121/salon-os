/**
 * Money helpers · MASTER-PLAN §10.
 *
 * - Storage: cents (BIGINT equivalent; number here for UI · Worker uses string
 *   BIGINT serialisation on write).
 * - GST: tax-inclusive 9 / 109 split (SG standard).
 * - Format: `tabular-nums` + 2 decimal places; currency default SGD.
 *
 * Merged A2 (cashier/schemes) + A4 (staff/salary) helpers. Callers pass either
 * app-locale (`'zh-CN' | 'en'`) or BCP-47 (`'zh-SG' | 'en-SG'`); both fall
 * through to Intl.NumberFormat so either shape works.
 */

const FORMATTERS: Record<string, Intl.NumberFormat> = {};

function fmtFor(locale: string): Intl.NumberFormat {
  // Normalise app-locale aliases into SG BCP-47 tags the browser speaks.
  const resolved = locale === 'zh-CN' ? 'zh-SG' : locale === 'en' ? 'en-SG' : locale;
  if (!FORMATTERS[resolved]) {
    FORMATTERS[resolved] = new Intl.NumberFormat(resolved, {
      style: 'currency',
      currency: 'SGD',
      currencyDisplay: 'symbol',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }
  return FORMATTERS[resolved]!;
}

/** Format cents as SGD string. Locale-aware; accepts app-locale or BCP-47. */
export function formatCents(
  cents: number | null | undefined,
  locale: string = 'zh-CN'
): string {
  if (cents === null || cents === undefined || Number.isNaN(cents)) return '—';
  return fmtFor(locale).format(cents / 100);
}

/** Compact thousand-separator variant — no SGD prefix. Used in stat rows. */
export function formatCentsCompact(cents: number | null | undefined): string {
  if (cents === null || cents === undefined || Number.isNaN(cents)) return '—';
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents / 100);
  return `${sign}$${abs.toLocaleString('en-US', {
    maximumFractionDigits: 2,
    minimumFractionDigits: 2
  })}`;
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
  // Strict non-negative decimal (max 2 dp) only. `Number()` alone accepted hex
  // (0x10 → $16), scientific (1e3 → $1000), negatives, and >2dp (silently
  // rounded) — any of which becomes a bogus tender/scheme value.
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return 0;
  const n = Number(s);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100);
}

/** basis points → human percent ("6.00%" for 600). */
export function formatBps(bps: number): string {
  return `${(bps / 100).toFixed(2)}%`;
}
