/**
 * P5-C2 · `/api/reports/staff/*` unit tests.
 *
 * Same better-sqlite3-backed D1 surrogate as reports-revenue.test.ts.
 * Scope: seed 3 stores, 5 employees (with role-scope binding → Path B),
 * a handful of orders and a couple of attendance rows, then hit each
 * compute function and assert.
 *
 * Coverage:
 *   1. Performance shape + revenue aggregation + commission math.
 *   2. Scope isolation — manager storeId filter returns only employees
 *      whose PATH-B resolved store matches.
 *   3. Boss aggregates across all stores.
 *   4. Commission rate pulled from commission_bp.
 *   5. Attendance empty_source=true when no attendance rows exist.
 *   6. Attendance populated when rows present.
 */

import { describe, expect, it, beforeAll } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  computePerformance,
  computeCommission,
  computeAttendance
} from "../../src/routes/reports-staff";
import { computeEmployeeById } from "../../src/routes/employees";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function makeDB(Database: any) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sqlite = new Database(":memory:") as any;
  const schema = readFileSync(
    resolve(__dirname, "../../db/schema.sql"),
    "utf8"
  );
  sqlite.exec(schema);
  // FK parents
  sqlite.exec(`
    INSERT OR IGNORE INTO org_entities (id, uen, legal_name, entity_type)
      VALUES ('ent-dh', 'UEN-TEST', 'Dan Hana Group Pte Ltd', 'pte_ltd');
    INSERT OR IGNORE INTO org_stores (id, legacy_id, entity_id, display_name, service_category)
      VALUES ('store-1', 'store-1', 'ent-dh', 'Callista Studio', 'hair');
    INSERT OR IGNORE INTO org_stores (id, legacy_id, entity_id, display_name, service_category)
      VALUES ('store-2', 'store-2', 'ent-dh', 'new gen101', 'hair');
    INSERT OR IGNORE INTO org_stores (id, legacy_id, entity_id, display_name, service_category)
      VALUES ('store-3', 'store-3', 'ent-dh', 'Dan Hana', 'hair');
    INSERT OR IGNORE INTO sys_roles (id, name) VALUES ('manager', 'manager');
    INSERT OR IGNORE INTO sys_roles (id, name) VALUES ('staff', 'staff');
  `);
  return {
    _sqlite: sqlite,
    prepare(sql: string) {
      const prep = {
        bind(...args: unknown[]) {
          return {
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

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function seedEmployee(db: any, row: {
  id: string;
  name: string;
  post?: string | null;
  homeStoreId: string | null;
  commissionBp?: number | null;
  legacyId?: string | null;
}) {
  db._sqlite
    .prepare(
      `INSERT INTO emp_employees
         (id, legacy_id, display_name, name_normalized,
          home_store_id, post, status, commission_bp)
       VALUES (?, ?, ?, ?, ?, ?, 'active', ?)`
    )
    .run(
      row.id,
      row.legacyId ?? null,
      row.name,
      row.name.toLowerCase().replace(/\s+/g, ""),
      row.homeStoreId,
      row.post ?? null,
      row.commissionBp ?? null
    );
}

/**
 * Attach a sys_users + sys_user_roles row pointing `employee_id` at `emp_id`
 * with a given scope_store_id. This emulates the Path B binding that P5-C2
 * relies on.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function seedUserScopeForEmployee(db: any, row: {
  userId: string;
  loginName: string;
  employeeId: string;
  scopeStoreId: string | null;
  role?: string;
}) {
  db._sqlite
    .prepare(
      `INSERT INTO sys_users (id, tenant_id, login_name, password_hash, status, employee_id)
       VALUES (?, 'dan_hana_group', ?, 'pwhash', 'active', ?)`
    )
    .run(row.userId, row.loginName, row.employeeId);
  db._sqlite
    .prepare(
      `INSERT INTO sys_user_roles (user_id, role_id, scope_store_id)
       VALUES (?, ?, ?)`
    )
    .run(row.userId, row.role ?? "staff", row.scopeStoreId);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function seedOrder(db: any, row: {
  id: string;
  storeId: string;
  operatorId?: string | null;
  cashierId?: string | null;
  netCents: number;
  grossCents?: number;
  gstCents?: number;
  kind?: string;
  isRefund?: 0 | 1;
  transactionAt: string; // ISO UTC
}) {
  db._sqlite
    .prepare(
      `INSERT INTO txn_orders
         (id, tenant_id, entity_id, store_id, operator_id, cashier_id,
          kind, status, transaction_at, gross_cents, discount_cents,
          net_cents, gst_cents, is_refund)
       VALUES (?, 'dan_hana_group', 'ent-dh', ?, ?, ?, ?, 'posted', ?, ?, 0, ?, ?, ?)`
    )
    .run(
      row.id,
      row.storeId,
      row.operatorId ?? null,
      row.cashierId ?? null,
      row.kind ?? "consume",
      row.transactionAt,
      row.grossCents ?? row.netCents,
      row.netCents,
      row.gstCents ?? 0,
      row.isRefund ?? 0
    );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function seedAttendance(db: any, row: {
  empId: string;
  storeId: string;
  date: string;
  clockIn?: string | null;
  minutesLate?: number;
  deductionCents?: number;
}) {
  db._sqlite
    .prepare(
      `INSERT INTO emp_attendance
         (employee_id, store_id, date, clock_in, minutes_late, deduction_cents, source)
       VALUES (?, ?, ?, ?, ?, ?, 'manual')`
    )
    .run(
      row.empId,
      row.storeId,
      row.date,
      row.clockIn ?? `${row.date}T01:00:00Z`,
      row.minutesLate ?? 0,
      row.deductionCents ?? 0
    );
}

describe("P5-C2 · reports-staff", () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let Database: any;

  beforeAll(async () => {
    try {
      Database = (await import("better-sqlite3")).default;
      const probe = new Database(":memory:");
      probe.close();
    } catch (e) {
      console.warn(
        `[reports-staff.test] better-sqlite3 unavailable (${(e as Error).message}) — skipping.`
      );
      Database = null;
    }
  });

  it("performance · boss-global aggregates across stores", async () => {
    if (!Database) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);

    // Kelly works at store-1 (Callista) via path B (sys_user_roles.scope_store_id)
    // even though home_store_id=store-2 (the misleading default).
    seedEmployee(db, {
      id: "emp-kelly",
      name: "Kelly Hue Kiew Li",
      post: "发型师",
      homeStoreId: "store-2",
      commissionBp: 600,
      legacyId: "E010"
    });
    seedUserScopeForEmployee(db, {
      userId: "u-kelly",
      loginName: "kelly",
      employeeId: "emp-kelly",
      scopeStoreId: "store-1"
    });

    seedEmployee(db, {
      id: "emp-eric",
      name: "Eric Zhao",
      homeStoreId: "store-2",
      commissionBp: 500,
      legacyId: "E020"
    });
    seedUserScopeForEmployee(db, {
      userId: "u-eric",
      loginName: "eric",
      employeeId: "emp-eric",
      scopeStoreId: "store-2"
    });

    // 3 orders for Kelly at store-1, 2 for Eric at store-2.
    // All in business_date 2026-04-01 (SGT).
    const iso = (day: number) =>
      `2026-04-${day.toString().padStart(2, "0")}T02:00:00Z`; // 10am SGT
    seedOrder(db, {
      id: "o1",
      storeId: "store-1",
      operatorId: "emp-kelly",
      netCents: 10000,
      transactionAt: iso(1)
    });
    seedOrder(db, {
      id: "o2",
      storeId: "store-1",
      operatorId: "emp-kelly",
      netCents: 15000,
      transactionAt: iso(2)
    });
    seedOrder(db, {
      id: "o3",
      storeId: "store-1",
      operatorId: "emp-kelly",
      netCents: 20000,
      transactionAt: iso(3)
    });
    seedOrder(db, {
      id: "o4",
      storeId: "store-2",
      operatorId: "emp-eric",
      netCents: 8000,
      transactionAt: iso(1)
    });
    seedOrder(db, {
      id: "o5",
      storeId: "store-2",
      operatorId: "emp-eric",
      netCents: 12000,
      transactionAt: iso(2)
    });

    const res = await computePerformance(db as unknown as D1Database, {
      from: "2026-04-01",
      to: "2026-04-30"
    });

    expect(res.rows).toHaveLength(2);
    const kelly = res.rows.find((r) => r.staff_id === "emp-kelly")!;
    const eric = res.rows.find((r) => r.staff_id === "emp-eric")!;
    expect(kelly.revenue_cents).toBe("45000");
    expect(kelly.order_count).toBe(3);
    expect(kelly.avg_ticket_cents).toBe("15000");
    // commission = 45000 * 600 / 10000 = 2700
    expect(kelly.commission_cents).toBe("2700");
    expect(kelly.store_id).toBe("store-1"); // Path B resolved
    expect(kelly.store_name).toBe("Callista Studio");

    expect(eric.revenue_cents).toBe("20000");
    expect(eric.order_count).toBe(2);
    // commission = 20000 * 500 / 10000 = 1000
    expect(eric.commission_cents).toBe("1000");
    expect(eric.store_id).toBe("store-2");
  });

  it("performance · manager scope filters to own store via Path B", async () => {
    if (!Database) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);

    // Kelly bound to store-1 via user-role scope even though home_store_id=store-2
    seedEmployee(db, {
      id: "emp-kelly",
      name: "Kelly",
      homeStoreId: "store-2",
      commissionBp: 600
    });
    seedUserScopeForEmployee(db, {
      userId: "u-kelly",
      loginName: "kelly",
      employeeId: "emp-kelly",
      scopeStoreId: "store-1"
    });

    // Eric bound to store-2 (naturally)
    seedEmployee(db, {
      id: "emp-eric",
      name: "Eric",
      homeStoreId: "store-2",
      commissionBp: 500
    });

    const iso = `2026-04-05T02:00:00Z`;
    seedOrder(db, {
      id: "o1",
      storeId: "store-1",
      operatorId: "emp-kelly",
      netCents: 10000,
      transactionAt: iso
    });
    seedOrder(db, {
      id: "o2",
      storeId: "store-2",
      operatorId: "emp-eric",
      netCents: 8000,
      transactionAt: iso
    });

    // Manager of store-1 (Callista Studio) → only Kelly should show up.
    const res = await computePerformance(db as unknown as D1Database, {
      from: "2026-04-01",
      to: "2026-04-30",
      storeId: "store-1"
    });
    expect(res.rows.map((r) => r.staff_id)).toEqual(["emp-kelly"]);
    expect(res.rows[0]!.revenue_cents).toBe("10000");
  });

  it("commission · rate surfaces from commission_bp", async () => {
    if (!Database) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);

    seedEmployee(db, {
      id: "emp-a",
      name: "Alice",
      homeStoreId: "store-1",
      commissionBp: 600 // 6%
    });

    seedOrder(db, {
      id: "o1",
      storeId: "store-1",
      operatorId: "emp-a",
      netCents: 50000,
      transactionAt: "2026-04-10T02:00:00Z"
    });

    const res = await computeCommission(db as unknown as D1Database, {
      from: "2026-04-01",
      to: "2026-04-30"
    });
    expect(res.rows).toHaveLength(1);
    const alice = res.rows[0]!;
    expect(alice.commission_rate_pct).toBe(6);
    expect(alice.revenue_cents).toBe("50000");
    expect(alice.commission_cents).toBe("3000"); // 50000 * 600/10000
  });

  it("commission · boss sees employees across stores", async () => {
    if (!Database) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);

    seedEmployee(db, {
      id: "emp-a",
      name: "Alice",
      homeStoreId: "store-1",
      commissionBp: 600
    });
    seedEmployee(db, {
      id: "emp-b",
      name: "Bob",
      homeStoreId: "store-2",
      commissionBp: 500
    });

    seedOrder(db, {
      id: "o1",
      storeId: "store-1",
      operatorId: "emp-a",
      netCents: 10000,
      transactionAt: "2026-04-10T02:00:00Z"
    });
    seedOrder(db, {
      id: "o2",
      storeId: "store-2",
      operatorId: "emp-b",
      netCents: 20000,
      transactionAt: "2026-04-11T02:00:00Z"
    });

    const res = await computeCommission(db as unknown as D1Database, {
      from: "2026-04-01",
      to: "2026-04-30"
    });
    const ids = new Set(res.rows.map((r) => r.staff_id));
    expect(ids).toEqual(new Set(["emp-a", "emp-b"]));
  });

  it("attendance · empty_source=true when no rows in range", async () => {
    if (!Database) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);

    seedEmployee(db, {
      id: "emp-a",
      name: "Alice",
      homeStoreId: "store-1"
    });

    const res = await computeAttendance(db as unknown as D1Database, {
      from: "2026-04-01",
      to: "2026-04-30"
    });
    expect(res.empty_source).toBe(true);
  });

  it("attendance · populated rows aggregate correctly", async () => {
    if (!Database) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);

    seedEmployee(db, {
      id: "emp-a",
      name: "Alice",
      homeStoreId: "store-1"
    });

    seedAttendance(db, {
      empId: "emp-a",
      storeId: "store-1",
      date: "2026-04-10",
      minutesLate: 15,
      deductionCents: 1500
    });
    seedAttendance(db, {
      empId: "emp-a",
      storeId: "store-1",
      date: "2026-04-11",
      minutesLate: 0,
      deductionCents: 0
    });

    const res = await computeAttendance(db as unknown as D1Database, {
      from: "2026-04-01",
      to: "2026-04-30"
    });
    expect(res.empty_source).toBe(false);
    expect(res.rows).toHaveLength(1);
    const a = res.rows[0]!;
    expect(a.present_days).toBe(2);
    expect(a.late_days).toBe(1);
    expect(a.late_minutes_total).toBe(15);
    expect(a.deduction_cents).toBe(1500);
  });
});

describe("P5-C2 · computeEmployeeById", () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let Database: any;

  beforeAll(async () => {
    try {
      Database = (await import("better-sqlite3")).default;
      const probe = new Database(":memory:");
      probe.close();
    } catch {
      Database = null;
    }
  });

  it("returns null for missing id", async () => {
    if (!Database) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);
    const res = await computeEmployeeById(db as unknown as D1Database, "nope");
    expect(res).toBeNull();
  });

  it("returns detail with Path B store resolution", async () => {
    if (!Database) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);
    seedEmployee(db, {
      id: "emp-kelly",
      name: "Kelly Hue Kiew Li",
      post: "发型师",
      homeStoreId: "store-2", // legacy bad default
      commissionBp: 600,
      legacyId: "E010"
    });
    seedUserScopeForEmployee(db, {
      userId: "u-kelly",
      loginName: "kelly",
      employeeId: "emp-kelly",
      scopeStoreId: "store-1" // the real store
    });

    const res = await computeEmployeeById(
      db as unknown as D1Database,
      "emp-kelly"
    );
    expect(res).not.toBeNull();
    expect(res!.id).toBe("emp-kelly");
    expect(res!.name).toBe("Kelly Hue Kiew Li");
    expect(res!.code).toBe("E010");
    expect(res!.effective_store_id).toBe("store-1"); // Path B
    expect(res!.store_name).toBe("Callista Studio");
    expect(res!.source).toBe("master");
    expect(res!.commission_bp).toBe(600);
  });
});
