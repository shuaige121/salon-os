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

export function formatMoneyCents(
  cents: number | null | undefined,
  opts: { locale?: string } = {}
): string {
  if (cents === null || cents === undefined || Number.isNaN(cents)) return '—';
  return formatCents(cents, { locale: opts.locale ?? 'en-SG' });
}

export function formatNumber(value: number, locale = 'en-SG') {
  return new Intl.NumberFormat(locale).format(value);
}

export function formatDateSGT(input: string | Date | null | undefined, locale = 'en-SG') {
  if (!input) return '—';
  const d = typeof input === 'string' ? new Date(input) : input;
  return new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: 'Asia/Singapore'
  }).format(d);
}

export function formatDateTimeSGT(input: string | Date | null | undefined, locale = 'en-SG') {
  if (!input) return '—';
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

export const formatDate = formatDateSGT;
export const formatDateTime = formatDateTimeSGT;

export function maskMobile(input: string, role?: string): string {
  const value = input.trim();
  if (!value) return '—';
  if (role === 'owner' || role === 'boss' || role === 'admin') return value;
  const digits = value.replace(/\D/g, '');
  if (digits.length <= 4) return value;
  const suffix = digits.slice(-4);
  return value.startsWith('+') ? `+${digits.slice(0, 2)}****${suffix}` : `****${suffix}`;
}

export function initials(name: string | null | undefined): string {
  const text = (name ?? '').trim();
  if (!text) return 'NA';
  const parts = text.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]!.slice(0, 1)}${parts[1]!.slice(0, 1)}`.toUpperCase();
}

const AVATAR_TONES = [
  'bg-sky-100 text-sky-700',
  'bg-emerald-100 text-emerald-700',
  'bg-amber-100 text-amber-800',
  'bg-rose-100 text-rose-700',
  'bg-violet-100 text-violet-700',
  'bg-slate-100 text-slate-700'
];

export function avatarTone(seed: string | number | null | undefined): string {
  const text = String(seed ?? '');
  let hash = 0;
  for (let i = 0; i < text.length; i++) {
    hash = (hash * 31 + text.charCodeAt(i)) | 0;
  }
  return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length] ?? AVATAR_TONES[0]!;
}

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
