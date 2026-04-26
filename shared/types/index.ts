/**
 * Shared domain types — consumed by `api` (Hono Worker) and `web` (Next.js PWA).
 *
 * Keep this file dependency-free (pure TS). Runtime parsers (zod, etc.) live in
 * `api/` or `web/` and import from here. Schema source of truth is
 * `docs/MASTER-PLAN.md §6` and `docs/MRRJ-REFERENCE.md §2`.
 */

// ─── Identity / RBAC ────────────────────────────────────────────────────────

/** RBAC role (MASTER-PLAN §4). Keep the order = escalation ladder. */
export type Role = 'boss' | 'finance' | 'manager' | 'staff' | 'customer';

/** SG citizenship / work-permit classes (impacts CPF / FWL). */
export type WorkPermitType = 'SC' | 'PR' | 'WP' | 'SPass' | 'EP';

/** Supported UI locales (narrowed 2026-04-22 from 4 → 2). */
export type Locale = 'zh-CN' | 'en';

export interface User {
  id: string;
  tenantId: string;
  username: string;
  kind: Role;
  /** staff record id — present when kind ∈ {manager, staff, finance, boss} */
  linkedStaffId?: string;
  /** customer record id — present when kind === 'customer' */
  linkedCustomerId?: string;
  /** last chosen UI locale — cookie mirror */
  lang: Locale;
}

// ─── Organisation ───────────────────────────────────────────────────────────

/** Tenant = top-level customer of Salon OS (Dan Hana Group is tenant #1). */
export interface Tenant {
  id: string;
  name: string;
  status: 'active' | 'suspended' | 'archived';
  billingPlan: 'starter' | 'pro' | 'enterprise';
  createdAt: string; // ISO 8601
}

/** Legal entity (Pte Ltd). Joe has ~10 under Dan Hana umbrella. */
export interface Entity {
  id: string;
  tenantId: string;
  uen: string;
  name: string;
  gstRegistered: boolean;
  gstEffectiveDate?: string; // ISO date
  fiscalYearEndMonth: number; // 1-12
}

/** Store = physical salon location. 17 across Dan Hana today. */
export interface Store {
  id: string;
  tenantId: string;
  entityId: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  /** JSON blob of weekly hours; typed later in C6 settings. */
  openingHoursJson: string;
  /** GPS + WiFi fingerprint inputs for soft attendance. */
  wifiSubnetsJson: string;
}

// ─── Session shape (Auth mock) ──────────────────────────────────────────────

/**
 * What `src/lib/auth/mock.ts` stores in localStorage. Real JWT + WebAuthn in
 * Phase 3. Shape must stay stable so other agents can `import type`.
 */
export interface Session {
  userId: string;
  role: Role;
  /** active store (sidebar scoping). Boss/finance may swap via top-bar. */
  storeId: string;
  /** All entity ids the user can see (finance sees 10; manager sees 1). */
  entityIds: string[];
  lang: Locale;
  /**
   * P5-A2 · Display name of the authenticated user (sys_users.display_name
   * fallback to login_name when missing). Populated from `/auth/me` response
   * by `queryCurrentSession()` in the client and from the forwarded
   * `x-user-name` header by `getServerSession()` on the server. Optional for
   * backward-compat with any pre-P5-A2 callers that still shape a Session
   * literal without a name — downstream UI should treat missing as "unknown
   * user" and either render login_name or an empty placeholder rather than
   * fabricating a default (never "Joe").
   */
  name?: string;
}
