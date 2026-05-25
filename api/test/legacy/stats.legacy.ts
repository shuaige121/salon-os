/**
 * D1 · `/api/stats` unit test.
 *
 * Seeds a fresh in-memory SQLite from the real schema, drops a handful of
 * customers + orders spanning today, this month, and a long-ago date, then
 * calls `computeStats()` directly. We avoid booting Hono + a full HTTP
 * harness because the aggregation logic is the load-bearing part — the
 * route handler is a thin gate that's exercised by an integration test
 * later.
 *
 * Degrades gracefully when better-sqlite3's native binding isn't available
 * (matches api/test/unit/schema.test.ts and ingest.test.ts convention).
 *
 * SGT math — `date('now','+8 hours')` gives the SGT calendar day. We
 * construct UTC timestamps so that the corresponding `business_date` falls
 * on today / earlier this month / last year respectively.
 */

import { describe, expect, it, beforeAll } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { computeStats } from "../../src/routes/stats";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function makeDB(Database: any) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sqlite = new Database(":memory:") as any;
  const schema = readFileSync(
    resolve(__dirname, "../../db/schema.sql"),
    "utf8"
  );
  sqlite.exec(schema);

  // Seed FK parents the fixtures need.
  // P5-A1: seed two stores so the scope-aware tests can verify `WHERE
  // store_id = ?` filters correctly across divergent fixtures.
  sqlite.exec(`
    INSERT OR IGNORE INTO org_entities (id, uen, legal_name, entity_type)
      VALUES ('ent-dh', 'UEN-TEST', 'Dan Hana Group Pte Ltd', 'pte_ltd');
    INSERT OR IGNORE INTO org_stores (id, legacy_id, entity_id, display_name, service_category)
      VALUES ('store-1', 'store-1', 'ent-dh', 'Store 1', 'hair');
    INSERT OR IGNORE INTO org_stores (id, legacy_id, entity_id, display_name, service_category)
      VALUES ('store-2', 'store-2', 'ent-dh', 'Store 2', 'hair');
  `);

  return {
    _sqlite: sqlite,
    prepare(sql: string) {
      const prep = {
        bind(...args: unknown[]) {
          return {
            _sql: sql,
            _args: args,
            async first<T = unknown>() {
              const row = sqlite.prepare(sql).get(...args);
              return (row ?? null) as T | null;
            },
            async run() {
              const info = sqlite.prepare(sql).run(...args);
              return { success: true, meta: info };
            },
            async all<T = unknown>() {
              const rows = sqlite.prepare(sql).all(...args);
              return { results: rows as T[] };
            }
          };
        },
        async first<T = unknown>() {
          const row = sqlite.prepare(sql).get();
          return (row ?? null) as T | null;
        },
        async run() {
          const info = sqlite.prepare(sql).run();
          return { success: true, meta: info };
        },
        async all<T = unknown>() {
          const rows = sqlite.prepare(sql).all();
          return { results: rows as T[] };
        }
      };
      return prep;
    }
  };
}

/**
 * Build a UTC timestamp whose SGT calendar date is today minus `daysAgo`.
 *
 * We take "today in SGT" = UTC now + 8h, truncate to calendar day, then
 * subtract `daysAgo * 24h`. Adding a midday UTC offset (12h) lands the
 * UTC wallclock safely inside that same SGT day regardless of the current
 * hour (SGT days are UTC+8 through UTC+32, i.e. UTC 16:00 prev day through
 * UTC 15:59 this day — midnight UTC is safely inside).
 */
function sgtDayIsoAt(daysAgo: number): string {
  const nowUtcMs = Date.now();
  const sgtMs = nowUtcMs + 8 * 3600 * 1000;
  const sgtDayStartMs =
    Math.floor(sgtMs / (24 * 3600 * 1000)) * 24 * 3600 * 1000;
  // That `sgtDayStartMs` value is midnight-SGT expressed in "UTC +8h" space.
  // The true UTC instant for SGT midnight is sgtDayStartMs - 8h. Add 4h UTC
  // to sit firmly inside the SGT day (04:00 UTC = 12:00 SGT), then shift by
  // daysAgo calendar days.
  const utcInsideTheDay = sgtDayStartMs - 8 * 3600 * 1000 + 4 * 3600 * 1000;
  const shifted = utcInsideTheDay - daysAgo * 24 * 3600 * 1000;
  return new Date(shifted).toISOString();
}

describe("D1 · /api/stats · computeStats", () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let Database: any;

  beforeAll(async () => {
    try {
      Database = (await import("better-sqlite3")).default;
      const probe = new Database(":memory:");
      probe.close();
    } catch (e) {
      console.warn(
        `[stats.test] better-sqlite3 unavailable (${(e as Error).message}) — skipping.`
      );
      Database = null;
    }
  });

  it("aggregates members + orders + revenue over SGT today / this-month", async () => {
    if (!Database) return;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);

    // Seed 4 customers · 3 active, 1 inactive; 2 visited in the last 30 days,
    // 1 visited 60 days ago, 1 never visited.
    const cstStmt = db._sqlite.prepare(
      `INSERT INTO cst_customers
         (id, full_name, status, last_visit_at)
       VALUES (?, ?, ?, ?)`
    );
    cstStmt.run("cst-1", "Alice", "active", sgtDayIsoAt(5));
    cstStmt.run("cst-2", "Bob", "active", sgtDayIsoAt(20));
    cstStmt.run("cst-3", "Carol", "active", sgtDayIsoAt(60));
    cstStmt.run("cst-4", "Dan", "inactive", null);

    // Seed 5 orders:
    //   - 2 today (consume, revenue 100 + 200 = 300)
    //   - 1 earlier this month (consume, revenue 500)
    //   - 1 last year (should NOT count)
    //   - 1 refund today (is_refund = 1, should NOT count)
    const ordStmt = db._sqlite.prepare(
      `INSERT INTO txn_orders
         (id, entity_id, store_id, kind, status, transaction_at,
          gross_cents, discount_cents, net_cents, is_refund)
       VALUES (?, 'ent-dh', 'store-1', ?, ?, ?, ?, 0, ?, ?)`
    );
    ordStmt.run("ord-1", "consume", "posted", sgtDayIsoAt(0), 100_00, 100_00, 0);
    ordStmt.run("ord-2", "consume", "posted", sgtDayIsoAt(0), 200_00, 200_00, 0);
    // ord-mid-month: 5 days ago (should land within this calendar month unless
    // we're in the first 5 days — see guard below).
    ordStmt.run("ord-3", "consume", "posted", sgtDayIsoAt(5), 500_00, 500_00, 0);
    // ord-old: 400 days ago — never counts.
    ordStmt.run("ord-4", "consume", "posted", sgtDayIsoAt(400), 999_00, 999_00, 0);
    // ord-refund: today, is_refund=1 — excluded.
    ordStmt.run("ord-5", "refund", "posted", sgtDayIsoAt(0), 50_00, 50_00, 1);

    const res = await computeStats(db as unknown as D1Database);

    // Members
    expect(res.members_total).toBe(3); // excludes the inactive row
    expect(res.members_active_30d).toBe(2); // Alice (5d) + Bob (20d); Carol 60d & Dan null excluded

    // Orders — 2 today, refund excluded.
    expect(res.orders_today).toBe(2);

    // Revenue today = 300_00 cents (100 + 200).
    expect(res.revenue_today_cents).toBe("30000");

    // Month-aware asserts. Day 5 may fall into the previous SGT month when
    // today is 2026-04-01..2026-04-05. Rather than skip, assert the shape:
    // this_month >= today_count, and revenue_month >= revenue_today.
    expect(res.orders_this_month).toBeGreaterThanOrEqual(2);
    expect(Number(res.revenue_this_month_cents)).toBeGreaterThanOrEqual(30_000);

    // The month totals must NOT include the 400-day-old order (999_00) —
    // bounding check: month-to-date can't exceed today + 5-day-ago order.
    expect(Number(res.revenue_this_month_cents)).toBeLessThanOrEqual(
      30_000 + 50_000
    );
    expect(res.orders_this_month).toBeLessThanOrEqual(3);

    // Wire-shape contract — revenue fields are STRINGS (bigint-as-string).
    expect(typeof res.revenue_today_cents).toBe("string");
    expect(typeof res.revenue_this_month_cents).toBe("string");
    expect(typeof res.members_total).toBe("number");
    expect(typeof res.orders_today).toBe("number");
  });

  it("returns zeros for an empty database", async () => {
    if (!Database) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);
    const res = await computeStats(db as unknown as D1Database);
    expect(res).toEqual({
      members_total: 0,
      members_active_30d: 0,
      orders_today: 0,
      orders_this_month: 0,
      revenue_today_cents: "0",
      revenue_this_month_cents: "0"
    });
  });

  // ---------------------------------------------------------------------
  // P5-A1 scope cases
  //
  // Seeds a mixed fixture (2 customers + 3 orders per store, divergent
  // counts) and verifies:
  //
  //   (a) Boss (no storeId)              → sees the union across both stores
  //   (b) Manager scoped to store-1      → sees only store-1 rows
  //   (c) Finance drill-down to store-2  → sees only store-2 rows
  //
  // The manager cross-store-query 403 path is the middleware's job (see
  // api/test/unit/rbac.test.ts) — we exercise the scoping enforced inside
  // computeStats itself here.
  // ---------------------------------------------------------------------

  function seedTwoStores(db: ReturnType<typeof makeDB>): void {
    // store-1: 2 active customers visited recently; 2 orders today, 1 old.
    // store-2: 1 active customer visited recently; 1 order today, 1 old.
    const cstStmt = db._sqlite.prepare(
      `INSERT INTO cst_customers
         (id, full_name, status, last_visit_at, home_store_id)
       VALUES (?, ?, ?, ?, ?)`
    );
    cstStmt.run("cst-a1", "Alice S1", "active", sgtDayIsoAt(2), "store-1");
    cstStmt.run("cst-a2", "Bob S1",   "active", sgtDayIsoAt(10), "store-1");
    cstStmt.run("cst-b1", "Carol S2", "active", sgtDayIsoAt(5), "store-2");
    // Inactive — must be excluded from `members_total` regardless of scope.
    cstStmt.run("cst-z",  "Zed",      "inactive", null, "store-1");

    const ordStmt = db._sqlite.prepare(
      `INSERT INTO txn_orders
         (id, entity_id, store_id, kind, status, transaction_at,
          gross_cents, discount_cents, net_cents, is_refund)
       VALUES (?, 'ent-dh', ?, ?, ?, ?, ?, 0, ?, ?)`
    );
    // store-1: 2 orders today (100 + 200 = 300), 1 old order.
    ordStmt.run("ord-s1-1", "store-1", "consume", "posted", sgtDayIsoAt(0), 100_00, 100_00, 0);
    ordStmt.run("ord-s1-2", "store-1", "consume", "posted", sgtDayIsoAt(0), 200_00, 200_00, 0);
    ordStmt.run("ord-s1-3", "store-1", "consume", "posted", sgtDayIsoAt(400), 999_00, 999_00, 0);
    // store-2: 1 order today (500), 1 old order.
    ordStmt.run("ord-s2-1", "store-2", "consume", "posted", sgtDayIsoAt(0), 500_00, 500_00, 0);
    ordStmt.run("ord-s2-2", "store-2", "consume", "posted", sgtDayIsoAt(400), 888_00, 888_00, 0);
  }

  it("P5-A1 · boss with no storeId → aggregates across all stores", async () => {
    if (!Database) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);
    seedTwoStores(db);

    // No opts / null storeId both mean "global aggregate" — assert the
    // two-arg form behaves identically to the legacy one-arg form.
    const resGlobal = await computeStats(db as unknown as D1Database);
    const resExplicitNull = await computeStats(db as unknown as D1Database, {
      storeId: null
    });

    expect(resGlobal).toEqual(resExplicitNull);

    // 3 active customers across both stores (Zed is inactive).
    expect(resGlobal.members_total).toBe(3);
    expect(resGlobal.members_active_30d).toBe(3);
    // 3 orders today = 2 from store-1 + 1 from store-2.
    expect(resGlobal.orders_today).toBe(3);
    // Revenue today = 100 + 200 (store-1) + 500 (store-2) = 800 dollars.
    expect(resGlobal.revenue_today_cents).toBe("80000");
  });

  it("P5-A1 · manager scoped to store-1 → only store-1 rows", async () => {
    if (!Database) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);
    seedTwoStores(db);

    const res = await computeStats(db as unknown as D1Database, {
      storeId: "store-1"
    });

    // Only Alice + Bob (active, home_store_id=store-1); Zed inactive excluded.
    expect(res.members_total).toBe(2);
    expect(res.members_active_30d).toBe(2);
    // 2 orders today (store-1 only, not the 1 from store-2).
    expect(res.orders_today).toBe(2);
    // Revenue today = 100 + 200 = 300 dollars, not 800.
    expect(res.revenue_today_cents).toBe("30000");
    // Must NOT include store-2's 500 dollar order.
    expect(res.revenue_today_cents).not.toBe("80000");
  });

  it("P5-A1 · finance drill-down to store-2 → only store-2 rows", async () => {
    if (!Database) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);
    seedTwoStores(db);

    const res = await computeStats(db as unknown as D1Database, {
      storeId: "store-2"
    });

    // Only Carol (active, home_store_id=store-2).
    expect(res.members_total).toBe(1);
    expect(res.members_active_30d).toBe(1);
    // 1 order today from store-2.
    expect(res.orders_today).toBe(1);
    // Revenue today = 500 dollars.
    expect(res.revenue_today_cents).toBe("50000");
    // Must NOT bleed in store-1's 100 + 200 cents = 300 dollars.
    expect(res.revenue_today_cents).not.toBe("30000");
    expect(res.revenue_today_cents).not.toBe("80000");
  });
});
