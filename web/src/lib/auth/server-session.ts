/**
 * Salon OS · Server-side session reader (C8-C).
 *
 * The edge middleware (`web/src/middleware.ts`) verifies the HttpOnly JWT
 * session cookie and forwards the decoded identity as request headers:
 *
 *   x-user-id          — JWT sub
 *   x-user-role        — role string (boss | finance | manager | staff | customer)
 *   x-user-store-id    — primary store id ('' if global)
 *   x-user-entity-ids  — comma-separated entity ids
 *   x-user-scope       — legacy summary string (compat only)
 *
 * RSC pages (`page.tsx` under `app/[locale]/…`) reach that state via
 * `headers()` from `next/headers`. This module wraps the read + typing so
 * each page doesn't have to re-implement the header parsing and role
 * whitelisting.
 *
 * Safety: middleware already redirects any unauthenticated request to
 * /login before an RSC renders, so in practice these helpers only run with
 * a valid role header. The fallback `'staff'` default is a belt-and-braces
 * measure against mis-configuration (e.g. running a page without the
 * middleware matcher covering its path) — it downgrades to the least
 * privileged employee role rather than silently elevating.
 */
import { headers } from 'next/headers';
import type { Role } from '@salon-os/shared';

const ROLE_WHITELIST: readonly Role[] = [
  'boss',
  'finance',
  'manager',
  'staff',
  'customer'
] as const;

function narrowRole(raw: string | null | undefined): Role {
  if (!raw) return 'staff';
  return (ROLE_WHITELIST as readonly string[]).includes(raw) ? (raw as Role) : 'staff';
}

/**
 * Resolve the current user's role from middleware-injected `x-user-role`.
 *
 * Returns `'staff'` as a safe default if the header is missing or has an
 * unrecognised value — never `'boss'` — so misconfiguration fails closed.
 */
export async function getServerRole(): Promise<Role> {
  const h = await headers();
  return narrowRole(h.get('x-user-role'));
}

/**
 * Richer server-side session view, for pages that need storeId / entityIds
 * (e.g. scope filtering). Mirrors the headers the middleware attaches.
 *
 * P5-A2 adds `name` — display name (sys_users.display_name fallback
 * login_name) sourced from the `x-user-name` header. `null` when the header
 * is missing (misconfigured middleware or a pre-P5-A2 cookie that predates
 * the header injection). Consumers that greet the user should fall back to
 * a generic greeting rather than fabricating a default like "Joe".
 */
export interface ServerSessionView {
  userId: string | null;
  role: Role;
  storeId: string | null;
  entityIds: string[];
  name: string | null;
}

/**
 * P5-A2 · Decode the `x-user-name` header. Middleware URI-encodes the value
 * to keep non-ASCII display names (Chinese is the common case) within the
 * header byte-value rules. We tolerate a raw value too so the helper keeps
 * working if a future change on the middleware side omits encoding.
 */
function decodeNameHeader(raw: string | null | undefined): string | null {
  if (!raw || raw.length === 0) return null;
  try {
    const decoded = decodeURIComponent(raw);
    return decoded.length > 0 ? decoded : null;
  } catch {
    // Malformed percent-encoding — fall through to the raw value.
    return raw;
  }
}

export async function getServerSession(): Promise<ServerSessionView> {
  const h = await headers();
  const userId = h.get('x-user-id');
  const storeId = h.get('x-user-store-id');
  const entityIdsRaw = h.get('x-user-entity-ids') ?? '';

  return {
    userId: userId && userId.length > 0 ? userId : null,
    role: narrowRole(h.get('x-user-role')),
    storeId: storeId && storeId.length > 0 ? storeId : null,
    entityIds: entityIdsRaw
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0),
    name: decodeNameHeader(h.get('x-user-name'))
  };
}
