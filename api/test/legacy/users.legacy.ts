/**
 * P5-B4 · `/api/users` CRUD unit tests.
 *
 * Mirrors the D5 employees.test harness: better-sqlite3 backs an in-memory
 * D1 surrogate seeded with the real schema + roles. Tests hit the exported
 * CRUD helpers directly (no HTTP layer) so they exercise the same code the
 * Hono handlers call.
 *
 * Coverage:
 *   1. List shape — `{ total, page, limit, items[] }` with all wire fields.
 *   2. Create → fresh row lands with default role binding.
 *   3. Create with duplicate login_name → LOGIN_NAME_TAKEN.
 *   4. Update role → sys_user_roles primary swap; computeUsers sees new kind.
 *   5. Update status → column flips + `active` boolean derivation.
 *   6. Deactivate then reactivate round-trip — NEVER DELETEs rows.
 *   7. Filter by role + storeId via the sys_user_roles EXISTS path.
 */

import { describe, expect, it, beforeAll } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  computeUsers,
  createUser,
  deactivateUser,
  getUserById,
  reactivateUser,
  updateUser
} from "../../src/routes/users";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function makeDB(Database: any) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sqlite = new Database(":memory:") as any;
  const schema = readFileSync(
    resolve(__dirname, "../../db/schema.sql"),
    "utf8"
  );
  sqlite.exec(schema);
  // Enable FK enforcement — matches the middleware in api/src/index.ts.
  sqlite.pragma("foreign_keys = ON");

  // Seed org scaffolding for emp FK tests.
  sqlite.exec(`
    INSERT OR IGNORE INTO org_entities (id, uen, legal_name, entity_type)
      VALUES ('ent-dh', 'UEN-TEST', 'Dan Hana Group Pte Ltd', 'pte_ltd');
    INSERT OR IGNORE INTO org_stores (id, legacy_id, entity_id, display_name, service_category)
      VALUES ('store-1', 'store-1', 'ent-dh', 'Store 1', 'hair');
    INSERT OR IGNORE INTO org_stores (id, legacy_id, entity_id, display_name, service_category)
      VALUES ('store-2', 'store-2', 'ent-dh', 'Store 2', 'hair');
    INSERT OR IGNORE INTO emp_employees (id, display_name, name_normalized, status)
      VALUES ('emp-joe', 'Joe Tan', 'joetan', 'active');
  `);

  return {
    _sqlite: sqlite,
    prepare(sql: string) {
      return {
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
    }
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let Database: any;

beforeAll(async () => {
  try {
    Database = (await import("better-sqlite3")).default;
    const probe = new Database(":memory:");
    probe.close();
  } catch (e) {
    console.warn(
      `[users.test] better-sqlite3 unavailable (${(e as Error).message}) — skipping.`
    );
    Database = null;
  }
});

describe("P5-B4 · /api/users CRUD", () => {
  it("returns contract list shape with kind + linked_staff_id + active", async () => {
    if (!Database) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);

    const created = await createUser(db as unknown as D1Database, {
      login_name: "90010001",
      role: "boss"
    });
    expect(created.initial_password).toBe("000000");
    expect(created.user.kind).toBe("boss");
    expect(created.user.active).toBe(true);
    expect(created.user.status).toBe("active");
    expect(created.user.linked_staff_id).toBeNull();

    await createUser(db as unknown as D1Database, {
      login_name: "90030001",
      role: "manager",
      employee_id: "emp-joe",
      scope_store_id: "store-1",
      phone_e164: "+6591234567",
      email: "joe@example.sg"
    });

    const res = await computeUsers(db as unknown as D1Database, {});
    expect(res.page).toBe(1);
    expect(res.limit).toBe(20);
    expect(res.total).toBe(2);
    expect(res.items).toHaveLength(2);

    const byLogin = new Map(res.items.map((u) => [u.username, u]));
    const mgr = byLogin.get("90030001")!;
    expect(mgr.kind).toBe("manager");
    expect(mgr.phone_e164).toBe("+6591234567");
    expect(mgr.email).toBe("joe@example.sg");
    expect(mgr.scope_store_id).toBe("store-1");
    // linked_staff_id resolves to emp_employees.legacy_id when present; our
    // seed emp-joe has no legacy_id so it should fall back to employee_id.
    expect(mgr.linked_staff_id).toBe("emp-joe");
    expect(mgr.active).toBe(true);
    // Every row carries audit timestamps.
    expect(typeof mgr.created_at).toBe("string");
    expect(typeof mgr.updated_at).toBe("string");
  });

  it("rejects duplicate login_name with LOGIN_NAME_TAKEN", async () => {
    if (!Database) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);

    await createUser(db as unknown as D1Database, {
      login_name: "dup_user",
      role: "staff"
    });
    await expect(
      createUser(db as unknown as D1Database, {
        login_name: "dup_user",
        role: "staff"
      })
    ).rejects.toMatchObject({ code: "LOGIN_NAME_TAKEN" });
  });

  it("updateUser swaps role + status + reports changes", async () => {
    if (!Database) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);

    const c = await createUser(db as unknown as D1Database, {
      login_name: "mgr_a",
      role: "manager",
      scope_store_id: "store-1"
    });
    const id = c.id;

    // Promote to finance + change scope to null (finance is cross-store).
    const patched = await updateUser(db as unknown as D1Database, id, {
      role: "finance",
      scope_store_id: null
    });
    expect(patched.user.kind).toBe("finance");
    expect(patched.user.scope_store_id).toBeNull();
    expect(patched.changes.role).toEqual({ from: "manager", to: "finance" });

    // Idempotent role update returns no role change.
    const again = await updateUser(db as unknown as D1Database, id, {
      role: "finance"
    });
    expect(again.changes.role).toBeUndefined();

    // Status flip emits status change + the wire `active` boolean flips.
    const locked = await updateUser(db as unknown as D1Database, id, {
      status: "locked"
    });
    expect(locked.user.status).toBe("locked");
    expect(locked.user.active).toBe(false);
    expect(locked.changes.status).toEqual({ from: "active", to: "locked" });
  });

  it("deactivate → reactivate round-trip never hard-deletes", async () => {
    if (!Database) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);

    const c = await createUser(db as unknown as D1Database, {
      login_name: "soft_target",
      role: "staff"
    });
    const id = c.id;

    // Snapshot count — deactivate must not remove any sys_users row.
    const before = db._sqlite
      .prepare(`SELECT count(*) AS n FROM sys_users`)
      .get() as { n: number };
    expect(before.n).toBe(1);

    const down = await deactivateUser(db as unknown as D1Database, id);
    expect(down.active).toBe(false);
    expect(down.status).toBe("inactive");

    // Idempotent — second deactivate call returns same row without error.
    const down2 = await deactivateUser(db as unknown as D1Database, id);
    expect(down2.status).toBe("inactive");

    const afterDown = db._sqlite
      .prepare(`SELECT count(*) AS n FROM sys_users`)
      .get() as { n: number };
    expect(afterDown.n).toBe(1); // row still present

    const up = await reactivateUser(db as unknown as D1Database, id);
    expect(up.active).toBe(true);
    expect(up.status).toBe("active");
    // Lockout counters cleared on reactivate.
    const raw = db._sqlite
      .prepare(`SELECT failed_login_count, locked_until FROM sys_users WHERE id = ?`)
      .get(id) as { failed_login_count: number; locked_until: string | null };
    expect(raw.failed_login_count).toBe(0);
    expect(raw.locked_until).toBeNull();

    // `getUserById` returns the row post round-trip.
    const fresh = await getUserById(db as unknown as D1Database, id);
    expect(fresh).not.toBeNull();
    expect(fresh!.id).toBe(id);
  });

  it("filters by role + storeId via sys_user_roles EXISTS path", async () => {
    if (!Database) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);

    await createUser(db as unknown as D1Database, {
      login_name: "boss_a",
      role: "boss"
    });
    await createUser(db as unknown as D1Database, {
      login_name: "mgr_s1",
      role: "manager",
      scope_store_id: "store-1"
    });
    await createUser(db as unknown as D1Database, {
      login_name: "mgr_s2",
      role: "manager",
      scope_store_id: "store-2"
    });
    await createUser(db as unknown as D1Database, {
      login_name: "staff_s1",
      role: "staff",
      scope_store_id: "store-1"
    });

    const managers = await computeUsers(db as unknown as D1Database, {
      role: "manager"
    });
    expect(managers.total).toBe(2);
    expect(managers.items.every((u) => u.kind === "manager")).toBe(true);

    const store1 = await computeUsers(db as unknown as D1Database, {
      storeId: "store-1"
    });
    expect(store1.total).toBe(2);
    expect(new Set(store1.items.map((u) => u.username))).toEqual(
      new Set(["mgr_s1", "staff_s1"])
    );

    // Combined filter.
    const mgrS1 = await computeUsers(db as unknown as D1Database, {
      role: "manager",
      storeId: "store-1"
    });
    expect(mgrS1.total).toBe(1);
    expect(mgrS1.items[0]!.username).toBe("mgr_s1");
  });

  it("filters by status=inactive (virtual) + search by login_name", async () => {
    if (!Database) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);

    const a = await createUser(db as unknown as D1Database, {
      login_name: "alpha",
      role: "staff"
    });
    await createUser(db as unknown as D1Database, {
      login_name: "bravo",
      role: "staff"
    });
    const c = await createUser(db as unknown as D1Database, {
      login_name: "charlie",
      role: "staff"
    });

    await deactivateUser(db as unknown as D1Database, a.id);
    // Directly flip c to 'locked' via update — exercises the non-inactive
    // branch.
    await updateUser(db as unknown as D1Database, c.id, { status: "locked" });

    const inactive = await computeUsers(db as unknown as D1Database, {
      status: "inactive"
    });
    // 'inactive' is virtual → matches any status != 'active', so alpha
    // (status='inactive') + charlie (status='locked') both hit.
    expect(inactive.total).toBe(2);
    expect(inactive.items.every((u) => !u.active)).toBe(true);

    // Explicit status=locked returns only charlie.
    const locked = await computeUsers(db as unknown as D1Database, {
      status: "locked"
    });
    expect(locked.total).toBe(1);
    expect(locked.items[0]!.username).toBe("charlie");

    // Search hits login_name substring (NOCASE).
    const brSearch = await computeUsers(db as unknown as D1Database, {
      q: "brav"
    });
    expect(brSearch.total).toBe(1);
    expect(brSearch.items[0]!.username).toBe("bravo");
  });

  it("paginates with limit cap", async () => {
    if (!Database) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);

    for (let i = 0; i < 25; i++) {
      await createUser(db as unknown as D1Database, {
        login_name: `u${i.toString().padStart(2, "0")}`,
        role: "staff"
      });
    }

    const p1 = await computeUsers(db as unknown as D1Database, {
      page: 1,
      limit: 10
    });
    expect(p1.total).toBe(25);
    expect(p1.items).toHaveLength(10);
    expect(p1.items[0]!.username).toBe("u00");

    const p3 = await computeUsers(db as unknown as D1Database, {
      page: 3,
      limit: 10
    });
    expect(p3.items).toHaveLength(5);
    expect(p3.items[0]!.username).toBe("u20");

    const capped = await computeUsers(db as unknown as D1Database, {
      limit: 500
    });
    expect(capped.limit).toBe(100);
    expect(capped.total).toBe(25);
  });
});
