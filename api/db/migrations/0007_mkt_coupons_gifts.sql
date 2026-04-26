-- Salon OS · D1 migration 0007 · P5-B3 coupons + gifts CRUD · 2026-04-24
--
-- Contract: P5-B3 — persist admin-coupons + admin-gifts template management to D1.
-- Before this migration the /admin/coupons and /admin/gifts pages lived off
-- the `MOCK_COUPON_TEMPLATES` + `MOCK_GIFT_TEMPLATES` fixtures in
-- web/src/lib/fixtures/admin/* and reset on every refresh (local React state
-- mutation only). This migration gives them the D1 home they need.
--
-- Scope — templates only
-- ----------------------
-- We intentionally persist ONLY the *template* layer (CouponTemplate /
-- GiftTemplate — the rule + face-value + expiry definition). The *instance*
-- layer (CouponInstance / GiftInstance — issued codes to members) stays on
-- mock fixtures for this contract; P5-B4 (or the redemption contract)
-- will add the `mkt_coupon_instances` / `mkt_gift_instances` tables with
-- their FK constraints back into these templates.
--
-- Why split: instances require a member FK + store issuance FK + a strict
-- audit path (per-code redemption history). Trying to land both layers in
-- one contract pushes the change set past 300 LOC of SQL and leaks into the
-- ordering subsystem. Templates alone — the CRUD surface the admin pages
-- actually call from — are ~50 LOC and have zero cross-module entanglement.
--
-- Tables introduced
-- -----------------
--   mkt_coupons  — coupon template definitions (discount / voucher / fixed)
--   mkt_gifts    — gift-card template definitions (face value + entity link)
--
-- Soft-delete contract
-- --------------------
-- Per repo convention (see feedback_never_delete_employees) deletion is
-- represented as `status = 'archived'`. The `active BOOLEAN` column kept
-- as-is from the fixture schema doubles as the UI toggle (enable / disable);
-- `status` is the lifecycle column and only the API's DELETE handler writes
-- 'archived' there. The two are independent — an active=0 template is still
-- listable/editable (just not shown in "create new instance" pickers);
-- a status='archived' template is filtered out of the default list.
--
-- Column shape — mkt_coupons (matches MOCK_COUPON_TEMPLATES shape + tenancy)
-- -------------------------------------------------------------------------
--   id              TEXT PK                  (cpn_tpl_<suffix>)
--   tenant_id       TEXT NOT NULL            (multi-tenancy readiness — always 'dan_hana_group' today)
--   entity_id       TEXT NULL                (FK → org_entities, NULL = cross-entity)
--   store_scope     TEXT NULL                ('all' | store_id | NULL — NULL treated as 'all')
--   name_zh         TEXT NOT NULL            (primary display name; zh-CN baseline)
--   name_en         TEXT NULL                (optional English variant)
--   kind            TEXT NOT NULL            ('discount' | 'voucher' | 'fixed')
--   value_cents     INTEGER NOT NULL         (bps for 'discount', cents for others)
--   threshold_cents INTEGER NOT NULL DEFAULT 0
--   validity_days   INTEGER NOT NULL DEFAULT 30
--   usage_limit     INTEGER NOT NULL DEFAULT 0   (max issuances; 0 = unlimited)
--   issued_count    INTEGER NOT NULL DEFAULT 0   (incremented when instance is issued — future contract)
--   expires_at      TEXT NULL                 (optional template-level cutoff — future contract)
--   active          INTEGER NOT NULL DEFAULT 1   (0 = paused, 1 = live)
--   status          TEXT NOT NULL DEFAULT 'active' ('active' | 'archived' — soft-delete)
--   created_at      TEXT NOT NULL DEFAULT now-iso
--   updated_at      TEXT NOT NULL DEFAULT now-iso
--
-- Column shape — mkt_gifts (matches MOCK_GIFT_TEMPLATES)
-- ------------------------------------------------------
--   id               TEXT PK
--   tenant_id        TEXT NOT NULL
--   entity_id        TEXT NULL         (FK → org_entities; NULL = cross-entity)
--   store_scope      TEXT NULL
--   name_zh          TEXT NOT NULL
--   name_en          TEXT NULL
--   face_value_cents INTEGER NOT NULL
--   validity_days    INTEGER NOT NULL DEFAULT 180
--   usage_limit      INTEGER NOT NULL DEFAULT 0
--   issued_count     INTEGER NOT NULL DEFAULT 0
--   expires_at       TEXT NULL
--   active           INTEGER NOT NULL DEFAULT 1
--   status           TEXT NOT NULL DEFAULT 'active'
--   created_at       TEXT NOT NULL DEFAULT now-iso
--   updated_at       TEXT NOT NULL DEFAULT now-iso
--
-- Indexes
-- -------
-- Both tables get:
--   idx_*_tenant  (tenant_id, status)     — default list path filters by tenant + hides archived
--   idx_*_entity  (entity_id)              — admin entity-drill down pages
--   idx_*_active  (active, status)         — issuance picker (active=1 AND status='active')
--
-- Idempotency
-- -----------
-- `CREATE TABLE IF NOT EXISTS` so re-apply on the same DB is a no-op. The
-- D1 `d1_migrations` tracker prevents double-apply in prod regardless.
--
-- FK safety
-- ---------
-- `entity_id` references org_entities(id). Kept NULL-able so cross-entity
-- templates (e.g., group-wide promotional coupons) remain representable.
-- No `ON DELETE` cascade — we do not delete entity rows anywhere in the
-- system (also soft-delete per convention), so the cascade would never
-- fire. Keeping explicit NO ACTION so any future erroneous DELETE on
-- org_entities is loud rather than silently orphaning coupon rows.

-- NOTE: D1 (Cloudflare) rejects explicit BEGIN TRANSACTION / COMMIT at the
-- SQL layer (wraps each `.prepare()` into its own auto-commit). We keep the
-- per-statement idempotency via `CREATE TABLE IF NOT EXISTS` + `CREATE INDEX
-- IF NOT EXISTS`. Local better-sqlite3 test harness also runs fine without
-- the BEGIN/COMMIT (it auto-commits individual DDL statements).

-- ═══════════════════════════════════════════════════════════════════════
-- mkt_coupons
-- ═══════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS mkt_coupons (
  id              TEXT PRIMARY KEY,
  tenant_id       TEXT NOT NULL DEFAULT 'dan_hana_group',
  entity_id       TEXT,
  store_scope     TEXT,
  name_zh         TEXT NOT NULL COLLATE NOCASE,
  name_en         TEXT COLLATE NOCASE,
  kind            TEXT NOT NULL CHECK (kind IN ('discount','voucher','fixed')),
  value_cents     INTEGER NOT NULL,
  threshold_cents INTEGER NOT NULL DEFAULT 0,
  validity_days   INTEGER NOT NULL DEFAULT 30,
  usage_limit     INTEGER NOT NULL DEFAULT 0,
  issued_count    INTEGER NOT NULL DEFAULT 0,
  expires_at      TEXT,
  active          INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  status          TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  FOREIGN KEY (entity_id) REFERENCES org_entities(id)
);

CREATE INDEX IF NOT EXISTS idx_mkt_coupons_tenant ON mkt_coupons(tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_mkt_coupons_entity ON mkt_coupons(entity_id);
CREATE INDEX IF NOT EXISTS idx_mkt_coupons_active ON mkt_coupons(active, status);

-- ═══════════════════════════════════════════════════════════════════════
-- mkt_gifts
-- ═══════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS mkt_gifts (
  id                TEXT PRIMARY KEY,
  tenant_id         TEXT NOT NULL DEFAULT 'dan_hana_group',
  entity_id         TEXT,
  store_scope       TEXT,
  name_zh           TEXT NOT NULL COLLATE NOCASE,
  name_en           TEXT COLLATE NOCASE,
  face_value_cents  INTEGER NOT NULL,
  validity_days     INTEGER NOT NULL DEFAULT 180,
  usage_limit       INTEGER NOT NULL DEFAULT 0,
  issued_count      INTEGER NOT NULL DEFAULT 0,
  expires_at        TEXT,
  active            INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  status            TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  created_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  FOREIGN KEY (entity_id) REFERENCES org_entities(id)
);

CREATE INDEX IF NOT EXISTS idx_mkt_gifts_tenant ON mkt_gifts(tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_mkt_gifts_entity ON mkt_gifts(entity_id);
CREATE INDEX IF NOT EXISTS idx_mkt_gifts_active ON mkt_gifts(active, status);
