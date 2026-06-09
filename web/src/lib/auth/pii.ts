/**
 * Salon OS · server-side PII redaction boundary.
 *
 * The RSC payload that a Server Component hands to a Client Component is
 * serialized into the page and is fully visible in the browser (View Source /
 * DevTools / network). Masking a value in JSX therefore does NOT protect it —
 * the raw value has already been shipped. PII must be redacted HERE, on the
 * server, before it ever crosses into a Client Component.
 *
 * NRIC / FIN is MASTER-PLAN §4 "NRIC 隔离" — full value is finance-only.
 * Until the real backend lands a server-verifiable session (C-B1 /me) plus
 * at-rest encryption (MASTER-PLAN §6 staff(nric_encrypted, fin_encrypted)),
 * we cannot prove a caller is `finance` server-side, so NO ONE receives the
 * full value client-side: every client gets only the last 4 chars. The `role`
 * argument is the seam where the finance-only full-value path plugs in later.
 */
import type { Employee, ClientEmployee } from '@/lib/fixtures/staff';
import type { Role } from '@salon-os/shared';

/** Last 4 chars of an NRIC/FIN, e.g. "S1234567A" -> "567A". */
export function nricLast4(nric: string): string {
  return nric.slice(-4);
}

/**
 * Strip the full NRIC from an Employee before it crosses the client boundary,
 * exposing only `nricLast4`. Returns a ClientEmployee that is safe to pass to
 * Client Components.
 *
 * TODO(C-B1): when a server-verifiable session exists, allow `role === 'finance'`
 * to receive the decrypted full NRIC through a dedicated server action (never as
 * a bulk prop), and log the access for audit.
 */
export function toClientEmployee(
  employee: Employee,
  _opts?: { role?: Role }
): ClientEmployee {
  const { nric, ...rest } = employee;
  return { ...rest, nricLast4: nricLast4(nric) };
}
