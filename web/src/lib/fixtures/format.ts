/**
 * Money / date helpers shared by bills + reports.
 *
 * Amounts are BIGINT cents everywhere. NEVER do math in the display layer —
 * that's the fixtures' (and later, the server's) job. These helpers only
 * format.
 */

export function formatCents(
  cents: number,
  opts: { locale?: string; showSign?: boolean; signAsNegativeOnly?: boolean } = {}
): string {
  const locale = opts.locale ?? 'en-SG';
  const abs = Math.abs(cents) / 100;
  const formatted = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: 'SGD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(abs);
  if (cents < 0) return `-${formatted}`;
  if (opts.showSign && cents > 0) return `+${formatted}`;
  return formatted;
}

export function formatNumber(value: number, locale = 'en-SG') {
  return new Intl.NumberFormat(locale).format(value);
}

export function formatDateSGT(input: string | Date, locale = 'en-SG') {
  const d = typeof input === 'string' ? new Date(input) : input;
  return new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: 'Asia/Singapore'
  }).format(d);
}

export function formatDateTimeSGT(input: string | Date, locale = 'en-SG') {
  const d = typeof input === 'string' ? new Date(input) : input;
  return new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    timeZone: 'Asia/Singapore',
    hour12: false
  }).format(d);
}

/** Stable deterministic PRNG (Mulberry32) for fixture generation. */
export function seededRandom(seed: number) {
  let a = seed >>> 0;
  return function rand() {
    a = (a + 0x6d2b79f5) | 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pick<T>(arr: readonly T[], rand: () => number): T {
  const first = arr[0];
  if (first === undefined) {
    throw new Error('pick: empty array');
  }
  const idx = Math.floor(rand() * arr.length);
  return arr[idx] ?? first;
}

export function weighted<T>(
  entries: ReadonlyArray<readonly [T, number]>,
  rand: () => number
): T {
  const total = entries.reduce((s, [, w]) => s + w, 0);
  let r = rand() * total;
  for (const [val, w] of entries) {
    r -= w;
    if (r <= 0) return val;
  }
  const last = entries[entries.length - 1];
  if (!last) throw new Error('weighted: empty');
  return last[0];
}
