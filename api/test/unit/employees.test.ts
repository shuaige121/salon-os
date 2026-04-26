/**
 * D5 · `/api/employees` unit test.
 *
 * Mirrors the D2 members.test.ts harness: a minimal `better-sqlite3` D1
 * surrogate seeded with the real schema, then direct calls to
 * `computeEmployees(db, …)`. No HTTP layer — the Hono handler is a thin
 * cache-wrapper over this pure function.
 *
 * Coverage (per D5 AC):
 *   1. Shape — `{ total, page, limit, items[] }` with all contract fields
 *      present on each row, `needs_review` returned as 0/1, `source` derived
 *      per design note 6.
 *   2. Pagination math — `total` counts full result, `items.length` respects
 *      `limit`, page=2 returns the next slice.
 *   3. `needs_review` filter — seed 3 real + 4 ghosts, confirm
 *      `needsReview=true` returns only the 4 ghosts (and `needsReview=false`
 *      returns only the 3 real).
 *   4. Scope isolation — `storeId` filter only returns employees of that
 *      store (non-boss own_store semantics).
 */

import { describe, expect, it, beforeAll } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { computeEmployees } from "../../src/routes/employees";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function makeDB(Database: any) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sqlite = new Database(":memory:") as any;
  const schema = readFileSync(
    resolve(__dirname, "../../db/schema.sql"),
    "utf8"
  );
  sqlite.exec(schema);

  // FK parents — emp_employees.home_store_id → org_stores.id.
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
 * Seed helper — insert an employee with sane defaults.
 * Required fields per schema: id / display_name / name_normalized / status.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function seedEmployee(db: any, row: {
  id: string;
  displayName: string;
  legacyId?: string | null;
  phone?: string | null;
  homeStoreId?: string | null;
  post?: string | null;
  status?: string;
  hireDate?: string | null;
  needsReview?: 0 | 1;
}) {
  db._sqlite
    .prepare(
      `INSERT INTO emp_employees
         (id, legacy_id, display_name, name_normalized, phone_e164,
          home_store_id, post, status, hire_date, needs_review)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      row.id,
      row.legacyId ?? null,
      row.displayName,
      row.displayName.toLowerCase().replace(/\s+/g, ""),
      row.phone ?? null,
      row.homeStoreId ?? null,
      row.post ?? null,
      row.status ?? "active",
      row.hireDate ?? null,
      row.needsReview ?? 0
    );
}

describe("D5 · /api/employees · computeEmployees", () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let Database: any;

  beforeAll(async () => {
    try {
      Database = (await import("better-sqlite3")).default;
      const probe = new Database(":memory:");
      probe.close();
    } catch (e) {
      console.warn(
        `[employees.test] better-sqlite3 unavailable (${(e as Error).message}) — skipping.`
      );
      Database = null;
    }
  });

  it("returns contract shape + derives source from legacy_id/needs_review", async () => {
    if (!Database) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);

    // Real HR record (legacy_id set, needs_review=0) → source='master'.
    seedEmployee(db, {
      id: "emp-joe",
      legacyId: "E001",
      displayName: "Joe Tan",
      phone: "+6591234567",
      homeStoreId: "store-1",
      post: "发型师",
      status: "active",
      hireDate: "2024-01-15"
    });

    // Ghost row (no legacy_id, needs_review=1) → source='order_derived'.
    seedEmployee(db, {
      id: "emp-ghost",
      legacyId: null,
      displayName: "店长",
      homeStoreId: "store-1",
      needsReview: 1
    });

    // New row (no legacy_id, needs_review=0) → source=null.
    seedEmployee(db, {
      id: "emp-fresh",
      legacyId: null,
      displayName: "Alice Lim",
      homeStoreId: "store-1"
    });

    const res = await computeEmployees(db as unknown as D1Database, {});
    expect(res.total).toBe(3);
    expect(res.page).toBe(1);
    expect(res.limit).toBe(20);
    expect(res.items).toHaveLength(3);

    // Index by id for field assertions (list ordering is display_name ASC).
    const byId = new Map(res.items.map((r) => [r.id, r]));

    const joe = byId.get("emp-joe")!;
    expect(joe.code).toBe("E001");
    expect(joe.name).toBe("Joe Tan");
    expect(joe.phone).toBe("+6591234567");
    expect(joe.store_id).toBe("store-1");
    expect(joe.title).toBe("发型师");
    expect(joe.status).toBe("active");
    expect(joe.hire_date).toBe("2024-01-15");
    expect(joe.needs_review).toBe(0);
    expect(joe.source).toBe("master");

    const ghost = byId.get("emp-ghost")!;
    expect(ghost.needs_review).toBe(1);
    expect(ghost.source).toBe("order_derived");
    expect(ghost.code).toBeNull();

    const fresh = byId.get("emp-fresh")!;
    expect(fresh.needs_review).toBe(0);
    expect(fresh.source).toBeNull();
  });

  it("paginates (total, page, limit) correctly", async () => {
    if (!Database) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);

    for (let i = 0; i < 7; i++) {
      seedEmployee(db, {
        id: `emp-${i}`,
        displayName: `Z-Name-${i.toString().padStart(2, "0")}`,
        legacyId: `E${(100 + i).toString()}`,
        homeStoreId: "store-1"
      });
    }

    // Page 1, limit 3.
    const p1 = await computeEmployees(db as unknown as D1Database, {
      page: 1,
      limit: 3
    });
    expect(p1.total).toBe(7);
    expect(p1.page).toBe(1);
    expect(p1.limit).toBe(3);
    expect(p1.items).toHaveLength(3);
    expect(p1.items.map((e) => e.id)).toEqual(["emp-0", "emp-1", "emp-2"]);

    // Page 2 → next slice, same total.
    const p2 = await computeEmployees(db as unknown as D1Database, {
      page: 2,
      limit: 3
    });
    expect(p2.total).toBe(7);
    expect(p2.items.map((e) => e.id)).toEqual(["emp-3", "emp-4", "emp-5"]);

    // Page 3 → tail slice of 1.
    const p3 = await computeEmployees(db as unknown as D1Database, {
      page: 3,
      limit: 3
    });
    expect(p3.items.map((e) => e.id)).toEqual(["emp-6"]);

    // limit cap — 500 clamps to 100.
    const capped = await computeEmployees(db as unknown as D1Database, {
      limit: 500
    });
    expect(capped.limit).toBe(100);
    expect(capped.total).toBe(7);
  });

  it("filters by needs_review (3 real + 4 ghosts)", async () => {
    if (!Database) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);

    // 3 real HR records.
    seedEmployee(db, { id: "real-1", legacyId: "E001", displayName: "Joe Tan", homeStoreId: "store-1" });
    seedEmployee(db, { id: "real-2", legacyId: "E002", displayName: "Mary Lim", homeStoreId: "store-1" });
    seedEmployee(db, { id: "real-3", legacyId: "E003", displayName: "Sam Ng",  homeStoreId: "store-2" });

    // 4 ghost rows (placeholder names from order ingest).
    seedEmployee(db, { id: "ghost-1", displayName: "店长", homeStoreId: "store-1", needsReview: 1 });
    seedEmployee(db, { id: "ghost-2", displayName: "1", homeStoreId: "store-1", needsReview: 1 });
    seedEmployee(db, { id: "ghost-3", displayName: "发型师A", homeStoreId: "store-2", needsReview: 1 });
    seedEmployee(db, { id: "ghost-4", displayName: "店员", homeStoreId: "store-2", needsReview: 1 });

    // No filter → all 7.
    const all = await computeEmployees(db as unknown as D1Database, {});
    expect(all.total).toBe(7);

    // needsReview=true → only the 4 ghosts.
    const ghostsOnly = await computeEmployees(db as unknown as D1Database, {
      needsReview: true
    });
    expect(ghostsOnly.total).toBe(4);
    expect(ghostsOnly.items.every((e) => e.needs_review === 1)).toBe(true);
    expect(new Set(ghostsOnly.items.map((e) => e.id))).toEqual(
      new Set(["ghost-1", "ghost-2", "ghost-3", "ghost-4"])
    );

    // needsReview=false → only the 3 real rows.
    const realOnly = await computeEmployees(db as unknown as D1Database, {
      needsReview: false
    });
    expect(realOnly.total).toBe(3);
    expect(realOnly.items.every((e) => e.needs_review === 0)).toBe(true);
    expect(new Set(realOnly.items.map((e) => e.id))).toEqual(
      new Set(["real-1", "real-2", "real-3"])
    );

    // status='ghost' is the virtual alias — same result as needsReview=true.
    const virtualGhost = await computeEmployees(db as unknown as D1Database, {
      status: "ghost"
    });
    expect(virtualGhost.total).toBe(4);
    expect(virtualGhost.items.every((e) => e.needs_review === 1)).toBe(true);
  });

  it("scopes by storeId (non-boss own_store semantics)", async () => {
    if (!Database) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);

    // 3 in store-1, 2 in store-2.
    seedEmployee(db, { id: "s1-a", displayName: "S1 Alpha",   homeStoreId: "store-1" });
    seedEmployee(db, { id: "s1-b", displayName: "S1 Bravo",   homeStoreId: "store-1" });
    seedEmployee(db, { id: "s1-c", displayName: "S1 Charlie", homeStoreId: "store-1" });
    seedEmployee(db, { id: "s2-a", displayName: "S2 Alpha",   homeStoreId: "store-2" });
    seedEmployee(db, { id: "s2-b", displayName: "S2 Bravo",   homeStoreId: "store-2" });

    // Scoped to store-1 (simulates a non-boss manager querying with their own
    // JWT storeId — the handler re-writes filter.storeId to the JWT claim).
    const s1 = await computeEmployees(db as unknown as D1Database, {
      storeId: "store-1"
    });
    expect(s1.total).toBe(3);
    expect(s1.items.every((e) => e.store_id === "store-1")).toBe(true);
    expect(s1.items.every((e) => e.id.startsWith("s1-"))).toBe(true);

    // Scoped to store-2 sees only 2 rows — no cross-store leakage.
    const s2 = await computeEmployees(db as unknown as D1Database, {
      storeId: "store-2"
    });
    expect(s2.total).toBe(2);
    expect(s2.items.every((e) => e.store_id === "store-2")).toBe(true);
  });

  it("P5-C2 · Path B scope binding via sys_user_roles.scope_store_id", async () => {
    if (!Database) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);

    // Seed: role table + 4 employees, all with home_store_id=store-2
    // (the broken default). 3 of them have sys_user_roles.scope_store_id=store-1
    // via sys_users.employee_id link — the Path B case. 1 stays bound to
    // store-2 only.
    db._sqlite.exec(`
      INSERT OR IGNORE INTO sys_roles (id, name) VALUES ('manager', 'manager');
      INSERT OR IGNORE INTO sys_roles (id, name) VALUES ('staff',   'staff');
    `);

    for (let i = 0; i < 3; i++) {
      seedEmployee(db, {
        id: `emp-p${i}`,
        displayName: `PathB Emp ${i}`,
        legacyId: `E${500 + i}`,
        homeStoreId: "store-2" // misleading default
      });
      db._sqlite
        .prepare(
          `INSERT INTO sys_users (id, tenant_id, login_name, password_hash, status, employee_id)
           VALUES (?, 'dan_hana_group', ?, 'pw', 'active', ?)`
        )
        .run(`u-p${i}`, `pathb${i}`, `emp-p${i}`);
      db._sqlite
        .prepare(
          `INSERT INTO sys_user_roles (user_id, role_id, scope_store_id)
           VALUES (?, 'staff', 'store-1')`
        )
        .run(`u-p${i}`);
    }
    // Control row — genuinely home_store_id=store-2, no user scope.
    seedEmployee(db, {
      id: "emp-only-s2",
      displayName: "Only Store 2",
      homeStoreId: "store-2"
    });

    // Manager of store-1 queries: should see the 3 Path B employees,
    // NOT the control row that only lives in store-2.
    const res = await computeEmployees(db as unknown as D1Database, {
      storeId: "store-1"
    });
    expect(res.total).toBe(3);
    expect(new Set(res.items.map((e) => e.id))).toEqual(
      new Set(["emp-p0", "emp-p1", "emp-p2"])
    );
    // Output store_id should resolve via Path B to store-1.
    expect(res.items.every((e) => e.store_id === "store-1")).toBe(true);

    // Manager of store-2 sees the control row plus all 3 Path B rows
    // because home_store_id=store-2 on all 4. That's correct — a
    // store-2 manager should see an employee whose home_store matches
    // their scope, even if the role binding points elsewhere. In
    // practice ingest will eventually align these, but the current
    // union semantics are the safe default.
    const s2 = await computeEmployees(db as unknown as D1Database, {
      storeId: "store-2"
    });
    expect(s2.total).toBe(4);
  });

  it("matches search by name substring, code prefix, and phone digits", async () => {
    if (!Database) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);

    seedEmployee(db, {
      id: "emp-a",
      legacyId: "E001",
      displayName: "Alice Lim",
      phone: "+6591234567",
      homeStoreId: "store-1"
    });
    seedEmployee(db, {
      id: "emp-b",
      legacyId: "E002",
      displayName: "Bob Ng",
      phone: "+6598765432",
      homeStoreId: "store-1"
    });

    // Name substring (NOCASE) → Alice.
    const byName = await computeEmployees(db as unknown as D1Database, {
      q: "lic"
    });
    expect(byName.total).toBe(1);
    expect(byName.items[0]!.id).toBe("emp-a");

    // Code prefix → Bob.
    const byCode = await computeEmployees(db as unknown as D1Database, {
      q: "E002"
    });
    expect(byCode.total).toBe(1);
    expect(byCode.items[0]!.id).toBe("emp-b");

    // Phone digits with +65/space/dash noise → Alice.
    const byPhone = await computeEmployees(db as unknown as D1Database, {
      q: "+65 9123"
    });
    expect(byPhone.total).toBe(1);
    expect(byPhone.items[0]!.id).toBe("emp-a");

    // No-match returns empty with correct shape.
    const none = await computeEmployees(db as unknown as D1Database, {
      q: "zzznoone"
    });
    expect(none.total).toBe(0);
    expect(none.items).toEqual([]);
  });
});
