import type { Role } from './auth.ts';

/**
 * Server-side PII redaction. This is the REAL enforcement boundary the mock web
 * app couldn't have (it masked client-side, leaking the raw value). Full NRIC is
 * finance-only; everyone else gets the last-4 form.
 */
export function nricForRole(nric: string, role: Role): string {
  if (!nric) return '';
  if (role === 'finance') return nric;
  return `••••${nric.slice(-4)}`;
}

/** Full mobile for boss/finance/manager; last-4 masked for staff. */
export function mobileForRole(mobile: string, role: Role): string {
  if (!mobile) return '';
  if (role === 'boss' || role === 'finance' || role === 'manager') return mobile;
  const d = mobile.replace(/\D/g, '');
  return d ? `****${d.slice(-4)}` : '';
}
