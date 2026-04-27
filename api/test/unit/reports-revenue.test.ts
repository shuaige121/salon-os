/**
 * D4 · `/api/reports/revenue` unit test.
 *
 * Mirrors the stats/members test harness: a minimal `better-sqlite3` D1
 * surrogate seeded with the real schema, then direct calls to
 * `computeRevenue(db, filters)`.
 *
 * Coverage:
 *   1. Shape — `{ from, to, groupBy, rows[] }` with all contract fields
 *      present on each row, `*_cents` as strings (bigint wire format).
 *   2. SGT boundary — UTC 15:59:59Z lands on the SGT previous day,
 *      UTC 16:00:00Z lands on the SGT next day. The `business_date`
 *      STORED column encodes this directly.
 *   3. Aggregation correctness — seed 10 orders across 3 stores and 5
 *      days → verify row grouping, SUMs, and counts.
 *   4. `groupBy=month` — same data re-aggregated into a month bucket.
 *   5. Refund exclusion — refund rows are reported separately
 *      (`refund_cents`, `refund_count`) and NEVER inflate `gross_cents`
 *      / `net_cents` / `txn_count`.
 */

import { describe, expect, it, beforeAll } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Hono } from "hono";
import { computeRevenue, handleRevenue } from "../../src/routes/reports-revenue";
import { requirePermission, type RbacVariables } from "../../src/middleware/rbac";
import type { Env } from "../../src/types";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function makeDB(Database: any) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sqlite = new Database(":memory:") as any;
  const schema = readFileSync(
    resolve(__dirname, "../../db/schema.sql"),
    "utf8"
  );
  sqlite.exec(schema);

  // FK parents — entity + 3 stores for aggregation tests.
  sqlite.exec(`
    INSERT OR IGNORE INTO org_entities (id, uen, legal_name, entity_type)
      VALUES ('ent-dh', 'UEN-TEST', 'Dan Hana Group Pte Ltd', 'pte_ltd');
    INSERT OR IGNORE INTO org_stores (id, legacy_id, entity_id, display_name, service_category)
      VALUES ('store-1', 'store-1', 'ent-dh', 'Store 1', 'hair');
    INSERT OR IGNORE INTO org_stores (id, legacy_id, entity_id, display_name, service_category)
      VALUES ('store-2', 'store-2', 'ent-dh', 'Store 2', 'hair');
    INSERT OR IGNORE INTO org_stores (id, legacy_id, entity_id, display_name, service_category)
      VALUES ('store-3', 'store-3', 'ent-dh', 'Store 3', 'hair');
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
 * Seed helper — inserts a posted order. `transactionAt` is UTC ISO; the
 * schema's STORED GENERATED business_date column will compute the SGT date
 * automatically.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function insertOrder(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  sqlite: any,
  args: {
    id: string;
    storeId: string;
    kind: string;
    transactionAt: string;
    gross: number;
    net: number;
    gst?: number;
    isRefund?: 0 | 1;
    status?: string;
  }
) {
  sqlite
    .prepare(
      `INSERT INTO txn_orders
         (id, entity_id, store_id, kind, status, transaction_at,
          gross_cents, discount_cents, net_cents, gst_cents, is_refund)
       VALUES (?, 'ent-dh', ?, ?, ?, ?, ?, 0, ?, ?, ?)`
    )
    .run(
      args.id,
      args.storeId,
      args.kind,
      args.status ?? "posted",
      args.transactionAt,
      args.gross,
      args.net,
      args.gst ?? 0,
      args.isRefund ?? 0
    );
}

describe("D4 · /api/reports/revenue · computeRevenue", () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let Database: any;

  beforeAll(async () => {
    try {
      Database = (await import("better-sqlite3")).default;
      const probe = new Database(":memory:");
      probe.close();
    } catch (e) {
      console.warn(
        `[reports-revenue.test] better-sqlite3 unavailable (${
          (e as Error).message
        }) — skipping.`
      );
      Database = null;
    }
  });

  it("returns contract shape + bigint-as-string *_cents", async () => {
    if (!Database) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);

    // One order at 2026-04-20 SGT (UTC 2026-04-19T16:00:00Z = 2026-04-20
    // 00:00 SGT) → business_date = '2026-04-20'.
    insertOrder(db._sqlite, {
      id: "ord-1",
      storeId: "store-1",
      kind: "consume",
      transactionAt: "2026-04-19T16:00:00Z",
      gross: 100_00,
      net: 100_00,
      gst: 9_00
    });

    const res = await computeRevenue(db as unknown as D1Database, {
      from: "2026-04-20",
      to: "2026-04-20"
    });

    expect(res.from).toBe("2026-04-20");
    expect(res.to).toBe("2026-04-20");
    expect(res.groupBy).toBe("day");
    expect(res.rows).toHaveLength(1);

    const r = res.rows[0]!;
    expect(r.period).toBe("2026-04-20");
    expect(r.store_id).toBe("store-1");
    expect(r.gross_cents).toBe("10000");
    expect(r.net_cents).toBe("10000");
    expect(r.gst_cents).toBe("900");
    expect(r.refund_cents).toBe("0");
    expect(r.txn_count).toBe(1);
    expect(r.refund_count).toBe(0);

    // bigint-as-string wire contract.
    expect(typeof r.gross_cents).toBe("string");
    expect(typeof r.net_cents).toBe("string");
    expect(typeof r.refund_cents).toBe("string");
    expect(typeof r.gst_cents).toBe("string");
  });

  it("groups SGT-correctly — UTC 15:59:59Z vs 16:00:00Z cross the day boundary", async () => {
    if (!Database) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);

    // 15:59:59Z + 8h = 23:59:59 SGT → SGT day = 2026-04-19.
    insertOrder(db._sqlite, {
      id: "ord-pre",
      storeId: "store-1",
      kind: "consume",
      transactionAt: "2026-04-19T15:59:59Z",
      gross: 50_00,
      net: 50_00
    });
    // 16:00:00Z + 8h = 00:00:00 SGT → SGT day = 2026-04-20.
    insertOrder(db._sqlite, {
      id: "ord-post",
      storeId: "store-1",
      kind: "consume",
      transactionAt: "2026-04-19T16:00:00Z",
      gross: 75_00,
      net: 75_00
    });

    // Only query the 19th.
    const d19 = await computeRevenue(db as unknown as D1Database, {
      from: "2026-04-19",
      to: "2026-04-19"
    });
    expect(d19.rows).toHaveLength(1);
    expect(d19.rows[0]!.period).toBe("2026-04-19");
    expect(d19.rows[0]!.gross_cents).toBe("5000");
    expect(d19.rows[0]!.txn_count).toBe(1);

    // Only query the 20th.
    const d20 = await computeRevenue(db as unknown as D1Database, {
      from: "2026-04-20",
      to: "2026-04-20"
    });
    expect(d20.rows).toHaveLength(1);
    expect(d20.rows[0]!.period).toBe("2026-04-20");
    expect(d20.rows[0]!.gross_cents).toBe("7500");
    expect(d20.rows[0]!.txn_count).toBe(1);

    // Query both — two rows (one per SGT day), no cross-day inflation.
    const both = await computeRevenue(db as unknown as D1Database, {
      from: "2026-04-19",
      to: "2026-04-20"
    });
    expect(both.rows).toHaveLength(2);
    expect(both.rows.map((r) => r.period)).toEqual([
      "2026-04-19",
      "2026-04-20"
    ]);
  });

  it("aggregates across stores + days correctly (10 orders / 3 stores / 5 days)", async () => {
    if (!Database) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);

    // Days 2026-04-15..19 SGT → use UTC 04:00Z which is always inside the
    // same-date SGT day (12:00 SGT). Safe regardless of DST/edge cases.
    const day = (n: number) =>
      `2026-04-${String(n).padStart(2, "0")}T04:00:00Z`;

    // store-1: $100 × 4 days (15,16,17,18) = $400 / 4 txns
    insertOrder(db._sqlite, {
      id: "s1-d15",
      storeId: "store-1",
      kind: "consume",
      transactionAt: day(15),
      gross: 100_00,
      net: 100_00
    });
    insertOrder(db._sqlite, {
      id: "s1-d16",
      storeId: "store-1",
      kind: "consume",
      transactionAt: day(16),
      gross: 100_00,
      net: 100_00
    });
    insertOrder(db._sqlite, {
      id: "s1-d17",
      storeId: "store-1",
      kind: "consume",
      transactionAt: day(17),
      gross: 100_00,
      net: 100_00
    });
    insertOrder(db._sqlite, {
      id: "s1-d18",
      storeId: "store-1",
      kind: "consume",
      transactionAt: day(18),
      gross: 100_00,
      net: 100_00
    });

    // store-2: $200 × 3 days (15,17,19) = $600 / 3 txns
    insertOrder(db._sqlite, {
      id: "s2-d15",
      storeId: "store-2",
      kind: "topup",
      transactionAt: day(15),
      gross: 200_00,
      net: 200_00
    });
    insertOrder(db._sqlite, {
      id: "s2-d17",
      storeId: "store-2",
      kind: "topup",
      transactionAt: day(17),
      gross: 200_00,
      net: 200_00
    });
    insertOrder(db._sqlite, {
      id: "s2-d19",
      storeId: "store-2",
      kind: "topup",
      transactionAt: day(19),
      gross: 200_00,
      net: 200_00
    });

    // store-3: $50 twice on same day (15) + $50 on day(19). Tests same-day
    // SUM collapse.
    insertOrder(db._sqlite, {
      id: "s3-d15a",
      storeId: "store-3",
      kind: "consume",
      transactionAt: day(15),
      gross: 50_00,
      net: 50_00
    });
    insertOrder(db._sqlite, {
      id: "s3-d15b",
      storeId: "store-3",
      kind: "consume",
      transactionAt: day(15),
      gross: 50_00,
      net: 50_00
    });
    insertOrder(db._sqlite, {
      id: "s3-d19",
      storeId: "store-3",
      kind: "consume",
      transactionAt: day(19),
      gross: 50_00,
      net: 50_00
    });

    const res = await computeRevenue(db as unknown as D1Database, {
      from: "2026-04-15",
      to: "2026-04-19"
    });

    // Distinct (period, store_id) rows: store-1 has 4, store-2 has 3, store-3
    // has 2 (d15 collapsed, d19). Total = 9 rows.
    expect(res.rows).toHaveLength(9);

    // store-3 d15 is the collapse-SUM check: both orders into one row.
    const s3d15 = res.rows.find(
      (r) => r.period === "2026-04-15" && r.store_id === "store-3"
    );
    expect(s3d15).toBeDefined();
    expect(s3d15!.gross_cents).toBe("10000");
    expect(s3d15!.net_cents).toBe("10000");
    expect(s3d15!.txn_count).toBe(2);

    // Full totals sanity check.
    const totalGross = res.rows.reduce(
      (acc, r) => acc + Number(r.gross_cents),
      0
    );
    // $400 (s1) + $600 (s2) + $150 (s3) = $1150 = 115_000 cents.
    expect(totalGross).toBe(115_000);

    const totalTxn = res.rows.reduce((acc, r) => acc + r.txn_count, 0);
    expect(totalTxn).toBe(10);

    // storeId filter narrows to one store only.
    const s2only = await computeRevenue(db as unknown as D1Database, {
      from: "2026-04-15",
      to: "2026-04-19",
      storeId: "store-2"
    });
    expect(s2only.rows.every((r) => r.store_id === "store-2")).toBe(true);
    expect(s2only.rows).toHaveLength(3);
  });

  it("groupBy=month collapses daily rows into YYYY-MM periods per store", async () => {
    if (!Database) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);

    // 3 orders in March, 2 in April — same store.
    insertOrder(db._sqlite, {
      id: "mar-a",
      storeId: "store-1",
      kind: "consume",
      transactionAt: "2026-03-05T04:00:00Z",
      gross: 100_00,
      net: 100_00
    });
    insertOrder(db._sqlite, {
      id: "mar-b",
      storeId: "store-1",
      kind: "consume",
      transactionAt: "2026-03-20T04:00:00Z",
      gross: 200_00,
      net: 200_00
    });
    insertOrder(db._sqlite, {
      id: "mar-c",
      storeId: "store-1",
      kind: "consume",
      transactionAt: "2026-03-28T04:00:00Z",
      gross: 300_00,
      net: 300_00
    });
    insertOrder(db._sqlite, {
      id: "apr-a",
      storeId: "store-1",
      kind: "consume",
      transactionAt: "2026-04-10T04:00:00Z",
      gross: 400_00,
      net: 400_00
    });
    insertOrder(db._sqlite, {
      id: "apr-b",
      storeId: "store-1",
      kind: "consume",
      transactionAt: "2026-04-25T04:00:00Z",
      gross: 500_00,
      net: 500_00
    });

    // Day grouping — should produce 5 rows.
    const byDay = await computeRevenue(db as unknown as D1Database, {
      from: "2026-03-01",
      to: "2026-04-30",
      groupBy: "day"
    });
    expect(byDay.groupBy).toBe("day");
    expect(byDay.rows).toHaveLength(5);

    // Month grouping — should collapse to 2 rows (2026-03, 2026-04).
    const byMonth = await computeRevenue(db as unknown as D1Database, {
      from: "2026-03-01",
      to: "2026-04-30",
      groupBy: "month"
    });
    expect(byMonth.groupBy).toBe("month");
    expect(byMonth.rows).toHaveLength(2);

    const mar = byMonth.rows.find((r) => r.period === "2026-03");
    const apr = byMonth.rows.find((r) => r.period === "2026-04");
    expect(mar).toBeDefined();
    expect(apr).toBeDefined();
    expect(mar!.gross_cents).toBe("60000"); // 100 + 200 + 300
    expect(mar!.txn_count).toBe(3);
    expect(apr!.gross_cents).toBe("90000"); // 400 + 500
    expect(apr!.txn_count).toBe(2);
  });

  it("excludes refunds from gross/net/txn_count, reports them separately", async () => {
    if (!Database) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);

    // Two posted revenue orders + one refund, all on the same SGT day.
    insertOrder(db._sqlite, {
      id: "ok-1",
      storeId: "store-1",
      kind: "consume",
      transactionAt: "2026-04-20T04:00:00Z",
      gross: 100_00,
      net: 100_00
    });
    insertOrder(db._sqlite, {
      id: "ok-2",
      storeId: "store-1",
      kind: "consume",
      transactionAt: "2026-04-20T06:00:00Z",
      gross: 250_00,
      net: 250_00
    });
    insertOrder(db._sqlite, {
      id: "rf-1",
      storeId: "store-1",
      // `kind='refund'` is the historical pattern but we don't filter on it —
      // the is_refund=1 flag is authoritative. Set kind='consume' here to
      // exercise the "refund via is_refund flag regardless of kind" path.
      kind: "consume",
      transactionAt: "2026-04-20T08:00:00Z",
      gross: 50_00,
      net: 50_00,
      isRefund: 1
    });

    const res = await computeRevenue(db as unknown as D1Database, {
      from: "2026-04-20",
      to: "2026-04-20"
    });

    expect(res.rows).toHaveLength(1);
    const r = res.rows[0]!;
    // gross/net/txn only reflect the 2 non-refund orders.
    expect(r.gross_cents).toBe("35000"); // 100 + 250
    expect(r.net_cents).toBe("35000");
    expect(r.txn_count).toBe(2);
    // Refund side reports the third row.
    expect(r.refund_cents).toBe("5000");
    expect(r.refund_count).toBe(1);

    // Drafts / void statuses must not leak in either side.
    insertOrder(db._sqlite, {
      id: "draft-1",
      storeId: "store-1",
      kind: "consume",
      transactionAt: "2026-04-20T10:00:00Z",
      gross: 999_00,
      net: 999_00,
      status: "draft"
    });
    insertOrder(db._sqlite, {
      id: "void-1",
      storeId: "store-1",
      kind: "consume",
      transactionAt: "2026-04-20T11:00:00Z",
      gross: 999_00,
      net: 999_00,
      status: "void"
    });

    const after = await computeRevenue(db as unknown as D1Database, {
      from: "2026-04-20",
      to: "2026-04-20"
    });
    expect(after.rows).toHaveLength(1);
    const r2 = after.rows[0]!;
    // Unchanged — drafts and voids filtered out.
    expect(r2.gross_cents).toBe("35000");
    expect(r2.txn_count).toBe(2);
  });
});

// ── Wave 2.2.3 D4-mgr-fix · handleRevenue role-scope behaviour ─────────────

describe("D4 · handleRevenue · manager scope fallback", () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let Database: any;

  beforeAll(async () => {
    try {
      Database = (await import("better-sqlite3")).default;
      const probe = new Database(":memory:");
      probe.close();
    } catch (e) {
      console.warn(
        `[reports-revenue.handler.test] better-sqlite3 unavailable (${
          (e as Error).message
        }) — skipping.`
      );
      Database = null;
    }
  });

  // Build a tiny Hono app mounting the real handler behind the real middleware
  // so role → effectiveStoreId semantics are exercised end-to-end (minus D1/KV
  // which we stub). CACHE is left undefined so the cache-through path is a
  // no-op — we only want to observe what SQL the handler generates.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function mkHandlerApp(db: any) {
    type AppEnv = { Bindings: Env; Variables: RbacVariables };
    const app = new Hono<AppEnv>();
    app.get(
      "/api/reports/revenue",
      requirePermission("reports:read"),
      handleRevenue
    );

    const env = {
      APP_ENV: "test",
      PUBLIC_BASE_URL: "http://localhost",
      TOKENS: {} as KVNamespace,
      CACHE: undefined as unknown as KVNamespace,
      IMPORTS: {} as R2Bucket,
      DOCS: {} as R2Bucket,
      RECEIPTS: {} as R2Bucket,
      DB: db as unknown as D1Database,
      JWT_SECRET: "test-secret"
    } as const satisfies Env;

    return { app, env };
  }

  // Seed helper re-used from the compute suite above.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function seedStores(sqlite: any) {
    sqlite.exec(`
      INSERT OR IGNORE INTO org_entities (id, uen, legal_name, entity_type)
        VALUES ('ent-dh', 'UEN-TEST', 'Dan Hana Group Pte Ltd', 'pte_ltd');
      INSERT OR IGNORE INTO org_stores (id, legacy_id, entity_id, display_name, service_category)
        VALUES ('store-A', 'store-A', 'ent-dh', 'Store A', 'hair');
      INSERT OR IGNORE INTO org_stores (id, legacy_id, entity_id, display_name, service_category)
        VALUES ('store-B', 'store-B', 'ent-dh', 'Store B', 'hair');
    `);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function seedOrders(sqlite: any) {
    sqlite
      .prepare(
        `INSERT INTO txn_orders
           (id, entity_id, store_id, kind, status, transaction_at,
            gross_cents, discount_cents, net_cents, gst_cents, is_refund)
         VALUES (?, 'ent-dh', ?, 'consume', 'posted', ?, ?, 0, ?, 0, 0)`
      )
      .run("o-a", "store-A", "2026-04-20T04:00:00Z", 100_00, 100_00);
    sqlite
      .prepare(
        `INSERT INTO txn_orders
           (id, entity_id, store_id, kind, status, transaction_at,
            gross_cents, discount_cents, net_cents, gst_cents, is_refund)
         VALUES (?, 'ent-dh', ?, 'consume', 'posted', ?, ?, 0, ?, 0, 0)`
      )
      .run("o-b", "store-B", "2026-04-20T04:00:00Z", 999_00, 999_00);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function makeD1Wrapper(sqlite: any) {
    return {
      prepare(sql: string) {
        return {
          bind(...args: unknown[]) {
            return {
              async all<T = unknown>() {
                const rows = sqlite.prepare(sql).all(...args);
                return { results: rows as T[] };
              }
            };
          }
        };
      }
    };
  }

  it("manager with matching ?storeId= → 200, results scoped to own store", async () => {
    if (!Database) return;
    const sqlite = new Database(":memory:");
    const schema = readFileSync(
      resolve(__dirname, "../../db/schema.sql"),
      "utf8"
    );
    sqlite.exec(schema);
    seedStores(sqlite);
    seedOrders(sqlite);

    const { app, env } = mkHandlerApp(makeD1Wrapper(sqlite));
    const res = await app.request(
      "/api/reports/revenue?from=2026-04-20&to=2026-04-20&storeId=store-A",
      {
        headers: {
          "x-user-id": "mgr-1",
          "x-user-role": "manager",
          "x-user-store-id": "store-A"
        }
      },
      env
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      rows: { store_id: string; gross_cents: string }[];
    };
    expect(body.rows).toHaveLength(1);
    expect(body.rows[0]!.store_id).toBe("store-A");
    expect(body.rows[0]!.gross_cents).toBe("10000");
  });

  it("manager with no ?storeId= → handler auto-scopes to user.storeId", async () => {
    if (!Database) return;
    const sqlite = new Database(":memory:");
    const schema = readFileSync(
      resolve(__dirname, "../../db/schema.sql"),
      "utf8"
    );
    sqlite.exec(schema);
    seedStores(sqlite);
    seedOrders(sqlite);

    const { app, env } = mkHandlerApp(makeD1Wrapper(sqlite));
    const res = await app.request(
      "/api/reports/revenue?from=2026-04-20&to=2026-04-20",
      {
        headers: {
          "x-user-id": "mgr-1",
          "x-user-role": "manager",
          "x-user-store-id": "store-A"
        }
      },
      env
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      rows: { store_id: string; gross_cents: string }[];
    };
    // Handler must have filtered to store-A (user.storeId) even without the
    // explicit ?storeId= query. Store-B's 999_00 row must NOT appear.
    expect(body.rows).toHaveLength(1);
    expect(body.rows[0]!.store_id).toBe("store-A");
    expect(body.rows[0]!.gross_cents).toBe("10000");
  });

  it("manager with mismatched ?storeId= → 403 SCOPE_MISMATCH", async () => {
    if (!Database) return;
    const sqlite = new Database(":memory:");
    const schema = readFileSync(
      resolve(__dirname, "../../db/schema.sql"),
      "utf8"
    );
    sqlite.exec(schema);
    seedStores(sqlite);
    seedOrders(sqlite);

    const { app, env } = mkHandlerApp(makeD1Wrapper(sqlite));
    const res = await app.request(
      "/api/reports/revenue?from=2026-04-20&to=2026-04-20&storeId=store-B",
      {
        headers: {
          "x-user-id": "mgr-1",
          "x-user-role": "manager",
          "x-user-store-id": "store-A"
        }
      },
      env
    );
    expect(res.status).toBe(403);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe("SCOPE_MISMATCH");
  });

  it("boss with no ?storeId= → handler returns aggregate across all stores", async () => {
    if (!Database) return;
    const sqlite = new Database(":memory:");
    const schema = readFileSync(
      resolve(__dirname, "../../db/schema.sql"),
      "utf8"
    );
    sqlite.exec(schema);
    seedStores(sqlite);
    seedOrders(sqlite);

    const { app, env } = mkHandlerApp(makeD1Wrapper(sqlite));
    const res = await app.request(
      "/api/reports/revenue?from=2026-04-20&to=2026-04-20",
      {
        headers: {
          "x-user-id": "boss-1",
          "x-user-role": "boss"
        }
      },
      env
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      rows: { store_id: string }[];
    };
    // Two rows (store-A + store-B) — no fallback to a single store.
    expect(body.rows).toHaveLength(2);
    const ids = body.rows.map((r) => r.store_id).sort();
    expect(ids).toEqual(["store-A", "store-B"]);
  });
});

// ═════════════════════════════════════════════════════════════════════════
// P5-C1 · Revenue drill-down `groupBy` modes
// ───────────────────────────────────────────────────────────────────────────
// Covers the 5 new `groupBy` dimensions wired by the 7 sub-pages:
//   store / service / staff / payment_method   and
//   `kind=topup` filter path (still a day/period mode, just narrower).
// Also covers the P0 by-store scope leak: a manager hitting `groupBy=store`
// without `?storeId=` must receive exactly ONE row (their own store), even
// though txn_orders across all stores fall in the date range.
// ═════════════════════════════════════════════════════════════════════════

describe("P5-C1 · computeRevenue · drill-down groupBy modes", () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let Database: any;

  beforeAll(async () => {
    try {
      Database = (await import("better-sqlite3")).default;
      const probe = new Database(":memory:");
      probe.close();
    } catch (e) {
      console.warn(
        `[reports-revenue.drilldown.test] better-sqlite3 unavailable (${
          (e as Error).message
        }) — skipping.`
      );
      Database = null;
    }
  });

  /**
   * Bigger fixture than the legacy suite — spans two stores, two service
   * categories, two operators, and three payment methods so each drill-down
   * has something non-trivial to aggregate.
   *
   * Seed summary (all SGT 2026-04-20, kind=consume unless noted):
   *   o-a1  store-1 operator-1 cat-hair   $100 net, via pm-cash
   *   o-a2  store-1 operator-1 cat-beauty $200 net, via pm-paynow
   *   o-a3  store-1 operator-2 cat-hair   $150 net, via pm-paynow
   *   o-b1  store-2 operator-2 cat-hair   $300 net, via pm-cash
   *   o-tp  store-1 operator-1 (topup)    $500 net, via pm-cash  (kind=topup)
   *   o-rf  store-1 operator-1 (refund)   $50  net, via pm-cash  (is_refund=1)
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function seedDrilldown(sqlite: any) {
    // makeDB() already seeds org_entities + store-1/store-2/store-3 with
    // display_name 'Store 1' / 'Store 2' / 'Store 3'. Override to the
    // Chinese names we assert on below (UPDATE bypasses INSERT OR IGNORE).
    sqlite.exec(`
      UPDATE org_stores SET display_name = 'Callista 牛车水' WHERE id = 'store-1';
      UPDATE org_stores SET display_name = 'Cleo 乌节路'    WHERE id = 'store-2';

      INSERT INTO emp_employees (id, display_name, name_normalized, home_store_id, commission_bp)
        VALUES ('operator-1', '陈美玲', 'chenmeiling', 'store-1', 1000);
      INSERT INTO emp_employees (id, display_name, name_normalized, home_store_id, commission_bp)
        VALUES ('operator-2', '王丽娜', 'wanglina',    'store-2', 800);

      INSERT INTO prd_categories (id, name, kind) VALUES ('cat-hair',   '剪发',   'service');
      INSERT INTO prd_categories (id, name, kind) VALUES ('cat-beauty', '美容',   'service');

      INSERT INTO prd_products (id, category_id, name, kind)
        VALUES ('prd-cut',   'cat-hair',   '男士剪发', 'service');
      INSERT INTO prd_products (id, category_id, name, kind)
        VALUES ('prd-color', 'cat-hair',   '染发',     'service');
      INSERT INTO prd_products (id, category_id, name, kind)
        VALUES ('prd-face',  'cat-beauty', '面部护理', 'service');

      INSERT INTO fin_payment_methods (id, method_type, display_name) VALUES
        ('pm-cash',   'cash',    '现金');
      INSERT INTO fin_payment_methods (id, method_type, display_name) VALUES
        ('pm-paynow', 'paynow',  'PayNow');
    `);

    // Orders
    const orders: Array<{
      id: string;
      store: string;
      op: string | null;
      kind: string;
      gross: number;
      net: number;
      refund: 0 | 1;
    }> = [
      { id: "o-a1", store: "store-1", op: "operator-1", kind: "consume",  gross: 100_00, net: 100_00, refund: 0 },
      { id: "o-a2", store: "store-1", op: "operator-1", kind: "consume",  gross: 200_00, net: 200_00, refund: 0 },
      { id: "o-a3", store: "store-1", op: "operator-2", kind: "consume",  gross: 150_00, net: 150_00, refund: 0 },
      { id: "o-b1", store: "store-2", op: "operator-2", kind: "consume",  gross: 300_00, net: 300_00, refund: 0 },
      { id: "o-tp", store: "store-1", op: "operator-1", kind: "topup",    gross: 500_00, net: 500_00, refund: 0 },
      { id: "o-rf", store: "store-1", op: "operator-1", kind: "consume",  gross: 50_00,  net: 50_00,  refund: 1 }
    ];
    for (const o of orders) {
      sqlite
        .prepare(
          `INSERT INTO txn_orders
             (id, entity_id, store_id, operator_id, kind, status, transaction_at,
              gross_cents, discount_cents, net_cents, gst_cents, is_refund)
           VALUES (?, 'ent-dh', ?, ?, ?, 'posted', '2026-04-20T04:00:00Z',
                   ?, 0, ?, 0, ?)`
        )
        .run(o.id, o.store, o.op, o.kind, o.gross, o.net, o.refund);
    }

    // Line items — only for the consume orders so service-revenue sums
    // match their net. o-a2 routes to beauty category; all others to hair.
    const items: Array<{ order: string; product: string; total: number }> = [
      { order: "o-a1", product: "prd-cut",   total: 100_00 },
      { order: "o-a2", product: "prd-face",  total: 200_00 },
      { order: "o-a3", product: "prd-color", total: 150_00 },
      { order: "o-b1", product: "prd-cut",   total: 300_00 }
    ];
    for (const it of items) {
      sqlite
        .prepare(
          `INSERT INTO txn_order_items
             (order_id, product_id, name_snapshot, kind,
              quantity, unit_price_cents, discount_cents, line_total_cents)
           VALUES (?, ?, 'snap', 'service', 1, ?, 0, ?)`
        )
        .run(it.order, it.product, it.total, it.total);
    }

    // Payments (one line per consume / topup order, matching their net).
    const pays: Array<{ order: string; method: string; amount: number }> = [
      { order: "o-a1", method: "pm-cash",   amount: 100_00 },
      { order: "o-a2", method: "pm-paynow", amount: 200_00 },
      { order: "o-a3", method: "pm-paynow", amount: 150_00 },
      { order: "o-b1", method: "pm-cash",   amount: 300_00 },
      { order: "o-tp", method: "pm-cash",   amount: 500_00 }
    ];
    for (const p of pays) {
      sqlite
        .prepare(
          `INSERT INTO txn_payments (order_id, payment_method_id, amount_cents)
           VALUES (?, ?, ?)`
        )
        .run(p.order, p.method, p.amount);
    }
  }

  it("groupBy=store returns one aggregate row per store with consume / topup split", async () => {
    if (!Database) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);
    seedDrilldown(db._sqlite);

    const res = await computeRevenue(db as unknown as D1Database, {
      from: "2026-04-20",
      to: "2026-04-20",
      groupBy: "store"
    });

    expect(res.groupBy).toBe("store");
    expect(res.rows).toHaveLength(2);

    const s1 = res.rows.find((r) => r.store_id === "store-1");
    const s2 = res.rows.find((r) => r.store_id === "store-2");
    expect(s1).toBeDefined();
    expect(s2).toBeDefined();

    // store-1: gross = 100 + 200 + 150 + 500 = 950 (consume + topup side, no refund)
    expect(s1!.gross_cents).toBe(String(950_00));
    expect(s1!.store_name).toBe("Callista 牛车水");
    expect(s1!.consume_cents).toBe(String(450_00));  // 100+200+150
    expect(s1!.topup_cents).toBe(String(500_00));
    expect(s1!.refund_cents).toBe(String(50_00));
    expect(s1!.refund_count).toBe(1);
    expect(s1!.txn_count).toBe(4);

    // store-2: gross = 300
    expect(s2!.gross_cents).toBe(String(300_00));
    expect(s2!.consume_cents).toBe(String(300_00));
    expect(s2!.topup_cents).toBe("0");
    expect(s2!.txn_count).toBe(1);

    // bigint-as-string wire contract for the new fields.
    expect(typeof s1!.consume_cents).toBe("string");
    expect(typeof s1!.topup_cents).toBe("string");
    expect(typeof s1!.package_cents).toBe("string");
  });

  it("groupBy=service groups by category (hair vs beauty)", async () => {
    if (!Database) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);
    seedDrilldown(db._sqlite);

    const res = await computeRevenue(db as unknown as D1Database, {
      from: "2026-04-20",
      to: "2026-04-20",
      groupBy: "service"
    });

    expect(res.groupBy).toBe("service");
    // Two categories (hair + beauty). Refund order has no item rows so it
    // doesn't fabricate a third bucket.
    expect(res.rows).toHaveLength(2);

    const hair = res.rows.find((r) => r.service_id === "cat-hair");
    const beauty = res.rows.find((r) => r.service_id === "cat-beauty");
    expect(hair).toBeDefined();
    expect(beauty).toBeDefined();

    // hair: 100 + 150 + 300 = 550 over 3 orders, avg = 550/3 = 183_33
    expect(hair!.revenue_cents).toBe(String(550_00));
    expect(hair!.txn_count).toBe(3);
    expect(hair!.avg_ticket_cents).toBe(String(Math.round((550_00) / 3)));
    expect(hair!.service_name).toBe("剪发");

    // beauty: 200 over 1 order
    expect(beauty!.revenue_cents).toBe(String(200_00));
    expect(beauty!.txn_count).toBe(1);
    expect(beauty!.avg_ticket_cents).toBe(String(200_00));
  });

  it("groupBy=staff attributes by operator and computes commission from commission_bp", async () => {
    if (!Database) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);
    seedDrilldown(db._sqlite);

    const res = await computeRevenue(db as unknown as D1Database, {
      from: "2026-04-20",
      to: "2026-04-20",
      groupBy: "staff"
    });

    expect(res.groupBy).toBe("staff");
    expect(res.rows).toHaveLength(2);

    const op1 = res.rows.find((r) => r.staff_id === "operator-1");
    const op2 = res.rows.find((r) => r.staff_id === "operator-2");
    expect(op1).toBeDefined();
    expect(op2).toBeDefined();

    // operator-1: gross = 100 + 200 + 500 (topup counted as gross) = 800, refund 50
    // net same as gross (no GST / discount).
    expect(op1!.gross_cents).toBe(String(800_00));
    expect(op1!.net_cents).toBe(String(800_00));
    expect(op1!.refund_cents).toBe(String(50_00));
    expect(op1!.txn_count).toBe(3);
    expect(op1!.staff_name).toBe("陈美玲");
    expect(op1!.store_name).toBe("Callista 牛车水");
    // commission = net * bp / 10_000 = 800_00 * 1000 / 10_000 = 8000 cents
    expect(op1!.commission_cents).toBe(String(80_00));

    // operator-2: 150 + 300 = 450 over 2 orders; bp=800 → 4500 * 800/10000 = 3600 cents
    expect(op2!.net_cents).toBe(String(450_00));
    expect(op2!.txn_count).toBe(2);
    expect(op2!.commission_cents).toBe(String(36_00));
    // avg_ticket_cents = 450_00 / 2 = 225_00
    expect(op2!.avg_ticket_cents).toBe(String(225_00));
  });

  it("groupBy=payment_method aggregates via txn_payments with share_pct", async () => {
    if (!Database) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);
    seedDrilldown(db._sqlite);

    const res = await computeRevenue(db as unknown as D1Database, {
      from: "2026-04-20",
      to: "2026-04-20",
      groupBy: "payment_method"
    });

    expect(res.groupBy).toBe("payment_method");
    expect(res.rows).toHaveLength(2);

    const cash = res.rows.find((r) => r.payment_method === "cash");
    const paynow = res.rows.find((r) => r.payment_method === "paynow");
    expect(cash).toBeDefined();
    expect(paynow).toBeDefined();

    // cash: 100 + 300 + 500 = 900, 3 payment rows
    expect(cash!.amount_cents).toBe(String(900_00));
    expect(cash!.txn_count).toBe(3);
    expect(cash!.payment_method_display).toBe("现金");

    // paynow: 200 + 150 = 350, 2 payment rows
    expect(paynow!.amount_cents).toBe(String(350_00));
    expect(paynow!.txn_count).toBe(2);
    expect(paynow!.payment_method_display).toBe("PayNow");

    // share_pct sums close to 100 (may round to 99.9/100.0 due to .1 precision).
    const shareSum = (cash!.share_pct ?? 0) + (paynow!.share_pct ?? 0);
    expect(shareSum).toBeCloseTo(100, 0);

    // cash share = 900/(900+350) = 72.0%
    expect(cash!.share_pct).toBeCloseTo(72.0, 1);
  });

  it("kind=topup narrows day/month aggregation to topup orders only", async () => {
    if (!Database) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);
    seedDrilldown(db._sqlite);

    // Same date range, explicit kind=topup: should return one row totalling
    // only the $500 topup order (consume + refund orders excluded).
    const res = await computeRevenue(db as unknown as D1Database, {
      from: "2026-04-20",
      to: "2026-04-20",
      groupBy: "day",
      kind: "topup"
    });

    expect(res.groupBy).toBe("day");
    // One store_id (store-1) × one day.
    expect(res.rows).toHaveLength(1);
    const r = res.rows[0]!;
    expect(r.store_id).toBe("store-1");
    expect(r.gross_cents).toBe(String(500_00));
    expect(r.net_cents).toBe(String(500_00));
    expect(r.txn_count).toBe(1);
    expect(r.refund_cents).toBe("0");
  });

  it("storeId filter narrows drill-down modes (groupBy=staff, store-2 only)", async () => {
    if (!Database) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);
    seedDrilldown(db._sqlite);

    const res = await computeRevenue(db as unknown as D1Database, {
      from: "2026-04-20",
      to: "2026-04-20",
      groupBy: "staff",
      storeId: "store-2"
    });

    // Only operator-2 handled store-2 orders.
    expect(res.rows).toHaveLength(1);
    expect(res.rows[0]!.staff_id).toBe("operator-2");
    expect(res.rows[0]!.net_cents).toBe(String(300_00));
  });
});

// ═════════════════════════════════════════════════════════════════════════
// P5-C1 · P0 scope-leak fix · manager `groupBy=store` must return 1 row
// ───────────────────────────────────────────────────────────────────────────
// Before P5-C1 the by-store page read a fixture that exposed all 11 stores
// regardless of role. The fix pushes scope enforcement server-side via
// `effectiveStoreId`. These handler-level tests pin the new behaviour so a
// future refactor can't re-leak.
// ═════════════════════════════════════════════════════════════════════════

describe("P5-C1 · handleRevenue · by-store scope enforcement", () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let Database: any;

  beforeAll(async () => {
    try {
      Database = (await import("better-sqlite3")).default;
      const probe = new Database(":memory:");
      probe.close();
    } catch (e) {
      console.warn(
        `[reports-revenue.scope.test] better-sqlite3 unavailable (${
          (e as Error).message
        }) — skipping.`
      );
      Database = null;
    }
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function mkHandlerApp(db: any) {
    type AppEnv = { Bindings: Env; Variables: RbacVariables };
    const app = new Hono<AppEnv>();
    app.get(
      "/api/reports/revenue",
      requirePermission("reports:read"),
      handleRevenue
    );
    const env = {
      APP_ENV: "test",
      PUBLIC_BASE_URL: "http://localhost",
      TOKENS: {} as KVNamespace,
      CACHE: undefined as unknown as KVNamespace,
      IMPORTS: {} as R2Bucket,
      DOCS: {} as R2Bucket,
      RECEIPTS: {} as R2Bucket,
      DB: db as unknown as D1Database,
      JWT_SECRET: "test-secret"
    } as const satisfies Env;
    return { app, env };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function seedManyStores(sqlite: any) {
    sqlite.exec(`
      INSERT OR IGNORE INTO org_entities (id, uen, legal_name, entity_type)
        VALUES ('ent-dh', 'UEN-TEST', 'Dan Hana Group Pte Ltd', 'pte_ltd');
    `);
    // 11 stores to mirror the production leak scenario.
    for (let i = 1; i <= 11; i++) {
      const sid = `store-${String(i).padStart(2, "0")}`;
      sqlite
        .prepare(
          `INSERT OR IGNORE INTO org_stores (id, legacy_id, entity_id, display_name, service_category)
           VALUES (?, ?, 'ent-dh', ?, 'hair')`
        )
        .run(sid, sid, `Store ${i}`);
      sqlite
        .prepare(
          `INSERT INTO txn_orders
             (id, entity_id, store_id, kind, status, transaction_at,
              gross_cents, discount_cents, net_cents, gst_cents, is_refund)
           VALUES (?, 'ent-dh', ?, 'consume', 'posted', '2026-04-20T04:00:00Z',
                   ?, 0, ?, 0, 0)`
        )
        .run(`ord-${sid}`, sid, 100_00 * i, 100_00 * i);
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function makeD1Wrapper(sqlite: any) {
    return {
      prepare(sql: string) {
        return {
          bind(...args: unknown[]) {
            return {
              async all<T = unknown>() {
                const rows = sqlite.prepare(sql).all(...args);
                return { results: rows as T[] };
              }
            };
          }
        };
      }
    };
  }

  it("manager with no ?storeId= on groupBy=store → exactly ONE row (own store)", async () => {
    if (!Database) return;
    const sqlite = new Database(":memory:");
    const schema = readFileSync(
      resolve(__dirname, "../../db/schema.sql"),
      "utf8"
    );
    sqlite.exec(schema);
    seedManyStores(sqlite);

    const { app, env } = mkHandlerApp(makeD1Wrapper(sqlite));
    const res = await app.request(
      "/api/reports/revenue?from=2026-04-20&to=2026-04-20&groupBy=store",
      {
        headers: {
          "x-user-id": "mgr-1",
          "x-user-role": "manager",
          "x-user-store-id": "store-05"
        }
      },
      env
    );

    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      groupBy: string;
      rows: { store_id: string; gross_cents: string }[];
    };
    expect(body.groupBy).toBe("store");
    // THIS is the P0 fix — one row, not 11.
    expect(body.rows).toHaveLength(1);
    expect(body.rows[0]!.store_id).toBe("store-05");
    // And it's the correct store's total (5 × 100_00 = 50_000 cents).
    expect(body.rows[0]!.gross_cents).toBe(String(500_00));
  });

  it("boss with no ?storeId= on groupBy=store → all 11 store rows", async () => {
    if (!Database) return;
    const sqlite = new Database(":memory:");
    const schema = readFileSync(
      resolve(__dirname, "../../db/schema.sql"),
      "utf8"
    );
    sqlite.exec(schema);
    seedManyStores(sqlite);

    const { app, env } = mkHandlerApp(makeD1Wrapper(sqlite));
    const res = await app.request(
      "/api/reports/revenue?from=2026-04-20&to=2026-04-20&groupBy=store",
      {
        headers: {
          "x-user-id": "boss-1",
          "x-user-role": "boss"
        }
      },
      env
    );

    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      rows: { store_id: string }[];
    };
    expect(body.rows).toHaveLength(11);
    // Rows returned ordered by gross_cents DESC; collect and check all 11
    // store IDs are present.
    const ids = body.rows.map((r) => r.store_id).sort();
    expect(ids).toEqual(
      Array.from({ length: 11 }, (_, i) => `store-${String(i + 1).padStart(2, "0")}`)
    );
  });

  it("manager on groupBy=payment_method → narrowed to own-store payments only", async () => {
    if (!Database) return;
    const sqlite = new Database(":memory:");
    const schema = readFileSync(
      resolve(__dirname, "../../db/schema.sql"),
      "utf8"
    );
    sqlite.exec(schema);
    seedManyStores(sqlite);

    // Add one payment per order using a shared pm-cash method so we can see
    // whether scope filtered out the other 10 stores' payments.
    sqlite.exec(`
      INSERT INTO fin_payment_methods (id, method_type, display_name)
        VALUES ('pm-cash', 'cash', '现金');
    `);
    for (let i = 1; i <= 11; i++) {
      const sid = `store-${String(i).padStart(2, "0")}`;
      sqlite
        .prepare(
          `INSERT INTO txn_payments (order_id, payment_method_id, amount_cents)
           VALUES (?, 'pm-cash', ?)`
        )
        .run(`ord-${sid}`, 100_00 * i);
    }

    const { app, env } = mkHandlerApp(makeD1Wrapper(sqlite));
    const res = await app.request(
      "/api/reports/revenue?from=2026-04-20&to=2026-04-20&groupBy=payment_method",
      {
        headers: {
          "x-user-id": "mgr-1",
          "x-user-role": "manager",
          "x-user-store-id": "store-05"
        }
      },
      env
    );

    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      rows: { payment_method: string; amount_cents: string; txn_count: number }[];
    };
    expect(body.rows).toHaveLength(1);
    // Only store-05's $500 payment should contribute — NOT the sum across all 11.
    expect(body.rows[0]!.payment_method).toBe("cash");
    expect(body.rows[0]!.amount_cents).toBe(String(500_00));
    expect(body.rows[0]!.txn_count).toBe(1);
  });
});
