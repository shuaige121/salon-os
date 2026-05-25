/**
 * D3 · `/api/orders` unit test.
 *
 * Mirrors members.test.ts harness: better-sqlite3 `:memory:` D1 surrogate,
 * real schema, direct calls to `computeOrders(db,…)`.
 *
 * Coverage (3 new tests — matches D3 contract):
 *   1. Shape + SGT date filter — an order at UTC `2025-01-01T16:00:00Z`
 *      has SGT business_date `2025-01-02`. Query with `from=to=2025-01-02`
 *      MUST include it; query with `from=to=2025-01-01` MUST exclude it.
 *      This is the concrete index-vs-UTC-substr regression guard.
 *   2. Store scope isolation — handler-equivalent behaviour: when
 *      `storeId=store-2` is passed, orders from store-1 do not leak.
 *   3. Pagination math — total respects filter, page=1/2 return the
 *      correct slices of an ordered result, limit 500 clamps to 100.
 */

import { describe, expect, it, beforeAll } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { computeOrders } from "../../src/routes/orders";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function makeDB(Database: any) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sqlite = new Database(":memory:") as any;
  const schema = readFileSync(
    resolve(__dirname, "../../db/schema.sql"),
    "utf8"
  );
  sqlite.exec(schema);

  // FK parents: entity + two stores + one customer so orders can reference
  // them cleanly. Customer is optional on txn_orders so walk-ins also work.
  sqlite.exec(`
    INSERT OR IGNORE INTO org_entities (id, uen, legal_name, entity_type)
      VALUES ('ent-dh', 'UEN-TEST', 'Dan Hana Group Pte Ltd', 'pte_ltd');
    INSERT OR IGNORE INTO org_stores (id, legacy_id, entity_id, display_name, service_category)
      VALUES ('store-1', 'store-1', 'ent-dh', 'Store 1', 'hair');
    INSERT OR IGNORE INTO org_stores (id, legacy_id, entity_id, display_name, service_category)
      VALUES ('store-2', 'store-2', 'ent-dh', 'Store 2', 'hair');
    INSERT OR IGNORE INTO cst_customers (id, full_name, phone_e164, home_store_id, status)
      VALUES ('cst-joe', 'Joe Tan', '+6591234567', 'store-1', 'active');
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

describe("D3 · /api/orders · computeOrders", () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let Database: any;

  beforeAll(async () => {
    try {
      Database = (await import("better-sqlite3")).default;
      const probe = new Database(":memory:");
      probe.close();
    } catch (e) {
      console.warn(
        `[orders.test] better-sqlite3 unavailable (${(e as Error).message}) — skipping.`
      );
      Database = null;
    }
  });

  it("filters by SGT business_date (not UTC) — order at UTC 16:00 lands on next SGT day", async () => {
    if (!Database) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);

    // Insert one order at `2025-01-01T16:00:00Z` — this is 2025-01-02 00:00 SGT.
    // The STORED generated column `business_date` = date(transaction_at, '+8 hours')
    // therefore materialises as '2025-01-02'. The filter must follow SGT, not UTC.
    db._sqlite.prepare(
      `INSERT INTO txn_orders
         (id, legacy_id, order_sn, entity_id, store_id, customer_id, kind, status,
          transaction_at, gross_cents, discount_cents, net_cents, gst_cents, is_refund)
       VALUES (?, ?, ?, 'ent-dh', 'store-1', 'cst-joe', 'consume', 'posted',
               ?, 100_00, 0, 100_00, 0, 0)`
    ).run("ord-sgt", "L-001", "Z202501010001", "2025-01-01T16:00:00Z");

    // UTC day (2025-01-01) — should NOT include the order.
    const utcDay = await computeOrders(db as unknown as D1Database, {
      from: "2025-01-01",
      to: "2025-01-01"
    });
    expect(utcDay.total).toBe(0);
    expect(utcDay.items).toEqual([]);

    // SGT day (2025-01-02) — should include the order.
    const sgtDay = await computeOrders(db as unknown as D1Database, {
      from: "2025-01-02",
      to: "2025-01-02"
    });
    expect(sgtDay.total).toBe(1);
    expect(sgtDay.items).toHaveLength(1);

    const row = sgtDay.items[0]!;
    // Contract-shape assertions on the row.
    expect(row.id).toBe("ord-sgt");
    expect(row.legacy_id).toBe("L-001");
    expect(row.order_number).toBe("Z202501010001");
    expect(row.business_date).toBe("2025-01-02");
    expect(row.transaction_at).toBe("2025-01-01T16:00:00Z");
    expect(row.customer_id).toBe("cst-joe");
    expect(row.customer_name).toBe("Joe Tan"); // denormalised via LEFT JOIN.
    expect(row.store_id).toBe("store-1");
    expect(row.kind).toBe("consume");
    expect(row.status).toBe("posted");
    expect(row.gross_cents).toBe("10000");
    expect(typeof row.gross_cents).toBe("string");
    expect(row.net_cents).toBe("10000");
    expect(row.is_refund).toBe(0);
  });

  it("scopes by storeId — cross-store leakage guard", async () => {
    if (!Database) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);

    const ord = db._sqlite.prepare(
      `INSERT INTO txn_orders
         (id, entity_id, store_id, customer_id, kind, status, transaction_at,
          gross_cents, discount_cents, net_cents, gst_cents, is_refund)
       VALUES (?, 'ent-dh', ?, NULL, 'consume', 'posted', ?, ?, 0, ?, 0, 0)`
    );
    // 3 in store-1, 2 in store-2 — all recent, same kind/status.
    ord.run("s1-a", "store-1", "2026-04-20T02:00:00Z", 100_00, 100_00);
    ord.run("s1-b", "store-1", "2026-04-20T03:00:00Z", 200_00, 200_00);
    ord.run("s1-c", "store-1", "2026-04-20T04:00:00Z", 300_00, 300_00);
    ord.run("s2-a", "store-2", "2026-04-20T02:00:00Z",  50_00,  50_00);
    ord.run("s2-b", "store-2", "2026-04-20T03:00:00Z",  75_00,  75_00);

    // storeId=store-2 → only store-2 rows visible.
    const scoped2 = await computeOrders(db as unknown as D1Database, {
      storeId: "store-2"
    });
    expect(scoped2.total).toBe(2);
    expect(scoped2.items.every((o) => o.store_id === "store-2")).toBe(true);
    expect(scoped2.items.map((o) => o.id).sort()).toEqual(["s2-a", "s2-b"]);

    // storeId=store-1 → only store-1 rows. Proves the WHERE fragment wires
    // correctly regardless of store identity (not just a "!= store-2" trick).
    const scoped1 = await computeOrders(db as unknown as D1Database, {
      storeId: "store-1"
    });
    expect(scoped1.total).toBe(3);
    expect(scoped1.items.every((o) => o.store_id === "store-1")).toBe(true);

    // No storeId (boss view) → everyone.
    const unscoped = await computeOrders(db as unknown as D1Database, {});
    expect(unscoped.total).toBe(5);
  });

  it("paginates (total, page, limit) and caps limit to 100", async () => {
    if (!Database) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);

    // 5 orders on 2026-04-20 at sequential UTC times so ORDER BY
    // business_date DESC, transaction_at DESC, id ASC → ord-e first.
    const ord = db._sqlite.prepare(
      `INSERT INTO txn_orders
         (id, entity_id, store_id, customer_id, kind, status, transaction_at,
          gross_cents, discount_cents, net_cents, gst_cents, is_refund)
       VALUES (?, 'ent-dh', 'store-1', NULL, 'consume', 'posted', ?, 0, 0, 0, 0, 0)`
    );
    ord.run("ord-a", "2026-04-20T02:00:00Z");
    ord.run("ord-b", "2026-04-20T03:00:00Z");
    ord.run("ord-c", "2026-04-20T04:00:00Z");
    ord.run("ord-d", "2026-04-20T05:00:00Z");
    ord.run("ord-e", "2026-04-20T06:00:00Z");

    // Page 1, limit 2 → newest two (ord-e, ord-d).
    const page1 = await computeOrders(db as unknown as D1Database, {
      page: 1,
      limit: 2,
      storeId: "store-1"
    });
    expect(page1.total).toBe(5);
    expect(page1.page).toBe(1);
    expect(page1.limit).toBe(2);
    expect(page1.items.map((o) => o.id)).toEqual(["ord-e", "ord-d"]);

    // Page 2 → next slice. Total stays the same.
    const page2 = await computeOrders(db as unknown as D1Database, {
      page: 2,
      limit: 2,
      storeId: "store-1"
    });
    expect(page2.total).toBe(5);
    expect(page2.page).toBe(2);
    expect(page2.items.map((o) => o.id)).toEqual(["ord-c", "ord-b"]);

    // Page 3 (last, partial).
    const page3 = await computeOrders(db as unknown as D1Database, {
      page: 3,
      limit: 2,
      storeId: "store-1"
    });
    expect(page3.items.map((o) => o.id)).toEqual(["ord-a"]);

    // limit=500 → clamped to 100 on the response. Only 5 orders exist so
    // items.length is still 5 but the `limit` field reflects the clamp.
    const capped = await computeOrders(db as unknown as D1Database, {
      limit: 500,
      storeId: "store-1"
    });
    expect(capped.limit).toBe(100);
    expect(capped.total).toBe(5);
    expect(capped.items).toHaveLength(5);
  });
});
