/**
 * C13 · Gift & Coupon Admin — Audit Log (module-level mutable array).
 *
 * Any create / revoke / issue action in the admin pages appends here at
 * runtime. The page footer shows the 5 most-recent entries.
 *
 * C6 agent provides the authority `lib/permissions.ts` — merge and switch then.
 *
 * WORM in production (audit_events table, 7-year retention per SG Companies
 * Act §199). This mock is in-memory only; reset on page reload.
 */

export type AuditAction =
  | 'gift.create'
  | 'gift.update'
  | 'gift.archive'
  | 'gift.revoke'
  | 'gift.bulk_issue'
  | 'coupon.create'
  | 'coupon.update'
  | 'coupon.archive'
  | 'coupon.revoke'
  | 'coupon.bulk_issue';

export interface AuditEntry {
  id: string;
  ts: string; // ISO-8601 SGT
  actorId: string;
  actorRole: string;
  action: AuditAction;
  /** Short human-readable description — no PII beyond mock label */
  description: string;
}

let _seq = 0;
function nextId(): string {
  return `audit_${Date.now().toString(36)}_${(++_seq).toString(36)}`;
}

/** Module-level mutable log — appended by all admin actions at runtime. */
export const AUDIT_LOG: AuditEntry[] = [
  {
    id: 'audit_seed_001',
    ts: '2026-04-22T09:14:00+08:00',
    actorId: 'usr_demo_boss',
    actorRole: 'boss',
    action: 'coupon.create',
    description: '创建优惠券模板「新客优惠券 $20」'
  },
  {
    id: 'audit_seed_002',
    ts: '2026-04-22T11:30:00+08:00',
    actorId: 'usr_demo_boss',
    actorRole: 'boss',
    action: 'gift.create',
    description: '创建礼品「护发精华礼品卡 $50」 · GFT-A1B2C3'
  },
  {
    id: 'audit_seed_003',
    ts: '2026-04-23T10:05:00+08:00',
    actorId: 'usr_demo_boss',
    actorRole: 'boss',
    action: 'coupon.bulk_issue',
    description: '批量发放 50 张优惠券 → 分群「所有活跃」'
  }
];

/**
 * Append a new audit entry and return it.
 * Called by every create / revoke / issue action.
 */
export function appendAudit(
  action: AuditAction,
  description: string,
  actorId = 'usr_demo_boss',
  actorRole = 'boss'
): AuditEntry {
  const entry: AuditEntry = {
    id: nextId(),
    ts: new Date().toISOString(),
    actorId,
    actorRole,
    action,
    description
  };
  AUDIT_LOG.unshift(entry);
  return entry;
}

/** Latest N entries (default 5) — for the page footer panel. */
export function recentAudit(n = 5): AuditEntry[] {
  return AUDIT_LOG.slice(0, n);
}
