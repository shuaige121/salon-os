'use client';

/**
 * P5-B1 · Refund action island for bills/[sn].
 *
 * Thin permission-gated wrapper around `RefundDialog`. We need this as a
 * separate client component because:
 *
 *   - `bills/[sn]/page.tsx` is a server component (async, uses
 *     `getTranslations` + `findOrder`). useSession is a client hook.
 *   - We must not hardcode role literals on the client — the gate pulls
 *     from `PERMISSIONS['pos.refund'].roles` so any policy change in
 *     `web/src/lib/permissions.ts` flows here automatically.
 *
 * The API still enforces `pos.refund` on the server via
 * `requirePermission('pos.refund')`, so hiding the button here is purely
 * UX affordance — not security.
 *
 * Props accept raw cents + SN so this island stays i18n-neutral (dialog
 * owns the copy). The `status` prop lets the parent suppress the button
 * when the order is already refunded/voided — preserving the contract AC
 * "Refund button ONLY for allowed roles" while also avoiding the dialog
 * when the server would 409 anyway.
 */

import * as React from 'react';
import { useSession } from '@/hooks/use-session';
import { can } from '@/lib/permissions';
import type { Role } from '@salon-os/shared';
import { RefundDialog } from './refund-dialog';

interface RefundActionsProps {
  sn: string;
  maxCents: number;
  /** Original order status. Hide button if already refunded/voided. */
  status?: 'posted' | 'void' | 'refunded' | string;
  /** Currency label — passed through to the dialog formatter. */
  currency?: string;
}

export function RefundActions({
  sn,
  maxCents,
  status = 'posted',
  currency = 'S$'
}: RefundActionsProps) {
  const { session, isLoading } = useSession();

  // While session is loading, render nothing rather than flash a button
  // that we might have to hide. Zero CLS on the actions row.
  if (isLoading) return null;
  if (!session) return null;
  if (!can(session.role as Role, 'pos.refund')) return null;

  // Only allow refund on posted orders — parent can still reveal the
  // button for other states by passing status='posted' explicitly, but the
  // default guards against common mistakes (refunding a void row).
  if (status !== 'posted') return null;
  if (maxCents <= 0) return null;

  return <RefundDialog sn={sn} maxCents={maxCents} currency={currency} />;
}
