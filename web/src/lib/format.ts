/**
 * Salon OS · shared formatting helpers.
 *
 * Money is stored as BIGINT cents per MASTER-PLAN §10. Displaying → divide by
 * 100 and format with `tabular-nums` on the render side.
 */

import type { Role } from '@salon-os/shared';
import { can } from './permissions';

/** Format BIGINT cents into `$X,XXX.YY` (SGD default). */
export function formatMoneyCents(
  cents: number,
  opts: { currency?: string; sign?: boolean; locale?: string } = {}
): string {
  const value = cents / 100;
  const currency = opts.currency ?? 'SGD';
  const locale = opts.locale ?? 'en-SG';
  const fmt = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    signDisplay: opts.sign ? 'always' : 'auto'
  });
  return fmt.format(value);
}

/** Compact money for chips — `$1.2k`. */
export function formatMoneyCentsCompact(cents: number, locale = 'en-SG'): string {
  const value = cents / 100;
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: 'SGD',
    notation: 'compact',
    maximumFractionDigits: 1
  }).format(value);
}

/** Format ISO date string → `2026-04-22` (neutral). */
export function formatDate(iso: string | null | undefined, locale = 'en-SG'): string {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat(locale === 'zh-CN' ? 'zh-SG' : 'en-SG', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      timeZone: 'Asia/Singapore'
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function formatDateTime(iso: string | null | undefined, locale = 'en-SG'): string {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat(locale === 'zh-CN' ? 'zh-SG' : 'en-SG', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Singapore'
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

/** RBAC mask for mobile per MASTER-PLAN §4 (staff see last-4 only). */
export function maskMobile(mobile: string, role: Role): string {
  if (!mobile) return '—';
  // C8-C: delegated to the canonical PERMISSIONS map. `member.view_full_mobile`
  // grants unmasked visibility to boss / finance / manager; staff + customer
  // fall through to the last-4 mask below.
  if (can(role, 'member.view_full_mobile')) return mobile;
  // staff / customer — mask to last 4
  const digits = mobile.replace(/\D/g, '');
  const last4 = digits.slice(-4).padStart(4, '*');
  return `****${last4}`;
}

/** Can this role see the member's full historical consumption? */
export function canSeeConsumptionHistory(role: Role): boolean {
  // C8-C: thin wrapper over PERMISSIONS['member.view_consumption_history'].
  return can(role, 'member.view_consumption_history');
}

/** Can this role see LTV / cross-store data? */
export function canSeeLTV(role: Role): boolean {
  // C8-C: thin wrapper over PERMISSIONS['member.view_ltv'].
  return can(role, 'member.view_ltv');
}

/** Seed a warm background tone from a string (avatar fallback). */
export function avatarTone(seed: string): string {
  const palette = [
    'bg-[oklch(0.88_0.06_35)] text-[oklch(0.32_0.12_35)]',
    'bg-[oklch(0.90_0.05_80)] text-[oklch(0.38_0.10_80)]',
    'bg-[oklch(0.88_0.05_150)] text-[oklch(0.30_0.12_150)]',
    'bg-[oklch(0.89_0.05_230)] text-[oklch(0.32_0.10_230)]',
    'bg-[oklch(0.90_0.04_300)] text-[oklch(0.34_0.10_300)]'
  ];
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0;
  return palette[Math.abs(h) % palette.length]!;
}

/** Initials from Chinese/English name (2 chars max). */
export function initials(name: string): string {
  if (!name) return '—';
  const trimmed = name.trim();
  // CJK — take the last 2 chars (姓名)
  if (/[一-鿿]/.test(trimmed)) {
    return trimmed.slice(-2);
  }
  const parts = trimmed.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return ((parts[0]?.[0] ?? '') + (parts[parts.length - 1]?.[0] ?? '')).toUpperCase();
}
