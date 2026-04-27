/**
 * Phase 3 P0 #1 — sys_audit_log writer helper.
 *
 * The `sys_audit_log` table is append-only (WORM) and powers PDPA compliance
 * + fraud forensics. Before this helper landed it existed as a schema with
 * zero writers, so audit queries always returned an empty set. This module
 * supplies the single canonical write path so every new action only needs
 * to pick an `action` string and call `writeAudit`.
 *
 * Schema reminder (api/db/schema.sql §sys_audit_log, current as of 2026-04):
 *   id            INTEGER PK AUTOINCREMENT
 *   tenant_id     TEXT NOT NULL DEFAULT 'dan_hana_group'
 *   occurred_at   TEXT NOT NULL DEFAULT now-iso
 *   actor_user_id TEXT NULL
 *   actor_ip      TEXT NULL
 *   action        TEXT NOT NULL        -- e.g. 'auth.login.success'
 *   subject_type  TEXT NOT NULL        -- e.g. 'sys_user'
 *   subject_id    TEXT NULL
 *   store_id      TEXT NULL
 *   old_json      TEXT NULL
 *   new_json      TEXT NULL
 *   note          TEXT NULL
 *
 * Note: the P0 contract spoke of `target_type/target_id/ip/ua/metadata`;
 * the live schema uses `subject_type/subject_id/actor_ip` + `old_json/
 * new_json/note`. We map:
 *   target_type → subject_type
 *   target_id   → subject_id
 *   ip          → actor_ip
 *   ua          → stored inside `note` as JSON with { ua, ... }
 *   metadata    → merged into `note` JSON
 * This keeps us schema-compatible without a migration (out of scope here).
 */

import type { D1Database } from "@cloudflare/workers-types";

export interface AuditInput {
  actorUserId?: string | null;
  /** role at time of action — recorded inside note.json for forensics */
  actorRole?: string | null;
  /** canonical dotted action name: 'auth.login.success', 'admin.ingest.start'... */
  action: string;
  /** subject_type — 'sys_user' | 'ingest_job' | 'order' | 'setting' ... */
  targetType: string;
  targetId?: string | null;
  ip?: string | null;
  ua?: string | null;
  storeId?: string | null;
  /** free-form extras merged into note.json alongside ua/role */
  metadata?: Record<string, unknown>;
}

/**
 * Append a single row to sys_audit_log. Safe to call from
 * `c.executionCtx.waitUntil(...)` so audit writes never block the response.
 *
 * This function swallows errors (logs to console) because the user-facing
 * operation must not fail just because the audit write hit D1 throttling.
 * If the audit log stops receiving rows, we catch it via the completeness
 * monitor that runs off-platform (out of scope for this contract).
 */
export async function writeAudit(db: D1Database, input: AuditInput): Promise<void> {
  try {
    const noteObj: Record<string, unknown> = {};
    if (input.ua) noteObj.ua = input.ua;
    if (input.actorRole) noteObj.actor_role = input.actorRole;
    if (input.metadata) {
      for (const [k, v] of Object.entries(input.metadata)) noteObj[k] = v;
    }
    const note = Object.keys(noteObj).length > 0 ? JSON.stringify(noteObj) : null;

    await db
      .prepare(
        `INSERT INTO sys_audit_log
           (actor_user_id, actor_ip, action, subject_type, subject_id, store_id, note)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        input.actorUserId ?? null,
        input.ip ?? null,
        input.action,
        input.targetType,
        input.targetId ?? null,
        input.storeId ?? null,
        note
      )
      .run();
  } catch (e) {
    // Never throw. The caller is almost always inside waitUntil; a throw
    // here would mark the tail task failed but not affect the response.
    // Logging via console keeps it visible in `wrangler tail`.
    console.error("[audit] writeAudit failed", {
      action: input.action,
      error: e instanceof Error ? e.message : String(e)
    });
  }
}

/**
 * Pull client IP from the Cloudflare request header, with a sane fallback.
 * `cf-connecting-ip` is added by CF's edge and is the authoritative source
 * for the client's real IP. If we ever run outside CF (tests) it may be
 * absent — fall back to `x-forwarded-for` first hop, else null.
 */
export function extractClientIp(
  getHeader: (name: string) => string | undefined
): string | null {
  const cf = getHeader("cf-connecting-ip");
  if (cf && cf.length > 0) return cf;
  const xff = getHeader("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first && first.length > 0) return first;
  }
  const real = getHeader("x-real-ip");
  if (real && real.length > 0) return real;
  return null;
}

/**
 * SHA-256 hash of a string, returned as lowercase hex, truncated to `len`
 * chars (default 12). Used for IP bucketing in the login-lockout KV key so
 * we never store raw IPs there — cuts PDPA exposure while preserving
 * per-IP brute-force bucketing.
 */
export async function hashIp(ip: string, len = 12): Promise<string> {
  const data = new TextEncoder().encode(ip);
  const digest = await crypto.subtle.digest("SHA-256", data);
  const bytes = new Uint8Array(digest);
  let hex = "";
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i]!.toString(16).padStart(2, "0");
  }
  return hex.slice(0, len);
}
