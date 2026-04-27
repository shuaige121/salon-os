/**
 * D2 · `/api/members` unit test.
 *
 * Mirrors the stats.test.ts harness: a minimal `better-sqlite3` D1 surrogate
 * seeded with the real schema, then direct calls to `computeMembers(db,…)`.
 *
 * Coverage:
 *   1. Shape — `{ total, page, limit, items[] }` with all contract fields
 *      present on each row, `total_spent_cents` returned as a string (bigint
 *      wire format), `tier`/`nric_masked` null per design note 4.
 *   2. Search filter — phone-digit prefix AND name substring find the same
 *      member (cross-validates the OR clause + digit-normalisation).
 *   3. Pagination math — `total` counts the full result, `items.length`
 *      respects `limit`, and page=2 returns the next slice.
 *   4. Store scope — `storeId` filter only returns members of that store.
 */

import { describe, expect, it, beforeAll } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { computeMembers } from "../../src/routes/members";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function makeDB(Database: any) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sqlite = new Database(":memory:") as any;
  const schema = readFileSync(
    resolve(__dirname, "../../db/schema.sql"),
    "utf8"
  );
  sqlite.exec(schema);

  // FK parents for customers + orders.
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

describe("D2 · /api/members · computeMembers", () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let Database: any;

  beforeAll(async () => {
    try {
      Database = (await import("better-sqlite3")).default;
      const probe = new Database(":memory:");
      probe.close();
    } catch (e) {
      console.warn(
        `[members.test] better-sqlite3 unavailable (${(e as Error).message}) — skipping.`
      );
      Database = null;
    }
  });

  it("returns contract shape + bigint-as-string total_spent_cents", async () => {
    if (!Database) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);

    // Seed: one active customer with two completed orders + one refund.
    db._sqlite.prepare(
      `INSERT INTO cst_customers
         (id, full_name, phone_e164, home_store_id, status, joined_at, last_visit_at)
       VALUES (?, ?, ?, ?, 'active', ?, ?)`
    ).run("cst-joe", "Joe Tan", "+6591234567", "store-1",
      "2024-01-15T00:00:00.000Z", "2026-04-20T10:00:00.000Z");

    // Two counted orders (100 + 250) + one refund (should NOT count).
    const ord = db._sqlite.prepare(
      `INSERT INTO txn_orders
         (id, entity_id, store_id, customer_id, kind, status, transaction_at,
          gross_cents, discount_cents, net_cents, is_refund)
       VALUES (?, 'ent-dh', 'store-1', ?, ?, 'posted', ?, ?, 0, ?, ?)`
    );
    ord.run("ord-1", "cst-joe", "consume", "2026-04-10T00:00:00Z", 100_00, 100_00, 0);
    ord.run("ord-2", "cst-joe", "consume", "2026-04-15T00:00:00Z", 250_00, 250_00, 0);
    ord.run("ord-3", "cst-joe", "refund",  "2026-04-20T00:00:00Z",  50_00,  50_00, 1);

    const res = await computeMembers(db as unknown as D1Database, {});

    expect(res.total).toBe(1);
    expect(res.page).toBe(1);
    expect(res.limit).toBe(20);
    expect(res.items).toHaveLength(1);

    const row = res.items[0]!;
    expect(row.id).toBe("cst-joe");
    expect(row.name).toBe("Joe Tan");
    expect(row.phone).toBe("+6591234567");
    expect(row.join_date).toBe("2024-01-15T00:00:00.000Z");
    expect(row.last_visit_date).toBe("2026-04-20T10:00:00.000Z");
    // Refund excluded — 100 + 250 = 350 SGD = 35_000 cents.
    expect(row.total_spent_cents).toBe("35000");
    expect(typeof row.total_spent_cents).toBe("string");
    // Design note 4 — no schema columns yet, intentional null.
    expect(row.tier).toBeNull();
    expect(row.nric_masked).toBeNull();
  });

  it("search matches by phone-digit prefix AND by name substring", async () => {
    if (!Database) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);

    const cst = db._sqlite.prepare(
      `INSERT INTO cst_customers
         (id, full_name, phone_e164, home_store_id, status)
       VALUES (?, ?, ?, 'store-1', 'active')`
    );
    cst.run("cst-a", "Alice Lim",  "+6591234567");
    cst.run("cst-b", "Bob Ng",     "+6598765432");
    cst.run("cst-c", "Charlie Ho", "+6590000001");

    // Phone prefix "9123" (with +65 / space / dash stripping) → only Alice.
    const byPhone = await computeMembers(db as unknown as D1Database, {
      q: "+65 9123"
    });
    expect(byPhone.total).toBe(1);
    expect(byPhone.items[0]!.id).toBe("cst-a");

    // Name substring "lic" (NOCASE) → only Alice.
    const byName = await computeMembers(db as unknown as D1Database, {
      q: "lic"
    });
    expect(byName.total).toBe(1);
    expect(byName.items[0]!.id).toBe("cst-a");

    // No-match search returns empty list but correct shape.
    const none = await computeMembers(db as unknown as D1Database, {
      q: "zzznoone"
    });
    expect(none.total).toBe(0);
    expect(none.items).toEqual([]);
  });

  it("paginates (total, page, limit) and scopes by storeId", async () => {
    if (!Database) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);

    const cst = db._sqlite.prepare(
      `INSERT INTO cst_customers
         (id, full_name, home_store_id, status, last_visit_at)
       VALUES (?, ?, ?, 'active', ?)`
    );
    // 5 in store-1, 2 in store-2. Use descending last_visit so order is stable.
    cst.run("s1-a", "S1 Alpha",   "store-1", "2026-04-20T00:00:00Z");
    cst.run("s1-b", "S1 Bravo",   "store-1", "2026-04-19T00:00:00Z");
    cst.run("s1-c", "S1 Charlie", "store-1", "2026-04-18T00:00:00Z");
    cst.run("s1-d", "S1 Delta",   "store-1", "2026-04-17T00:00:00Z");
    cst.run("s1-e", "S1 Echo",    "store-1", "2026-04-16T00:00:00Z");
    cst.run("s2-a", "S2 Alpha",   "store-2", "2026-04-15T00:00:00Z");
    cst.run("s2-b", "S2 Bravo",   "store-2", "2026-04-14T00:00:00Z");

    // Page 1, limit 2, store-1 scope.
    const page1 = await computeMembers(db as unknown as D1Database, {
      page: 1,
      limit: 2,
      storeId: "store-1"
    });
    expect(page1.total).toBe(5); // total respects filter
    expect(page1.page).toBe(1);
    expect(page1.limit).toBe(2);
    expect(page1.items.map((m) => m.id)).toEqual(["s1-a", "s1-b"]);

    // Page 2 → next slice, same total.
    const page2 = await computeMembers(db as unknown as D1Database, {
      page: 2,
      limit: 2,
      storeId: "store-1"
    });
    expect(page2.total).toBe(5);
    expect(page2.items.map((m) => m.id)).toEqual(["s1-c", "s1-d"]);

    // storeId='store-2' sees only 2 members. Cross-store leakage check.
    const scoped = await computeMembers(db as unknown as D1Database, {
      storeId: "store-2"
    });
    expect(scoped.total).toBe(2);
    expect(scoped.items.every((m) => m.id.startsWith("s2-"))).toBe(true);

    // limit cap — request 500 → clamp to 100 (we only have 7 so length<100
    // but the clamped `limit` field must be 100).
    const capped = await computeMembers(db as unknown as D1Database, {
      limit: 500
    });
    expect(capped.limit).toBe(100);
    expect(capped.total).toBe(7); // no store filter → all rows
  });
});
