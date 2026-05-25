import { beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import app from "../../src/index";
import { hashPassword } from "../../src/auth/pbkdf2";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let Database: any;

beforeAll(async () => {
  try {
    Database = (await import("better-sqlite3")).default;
  } catch (e) {
    console.warn(`[lean-security.test] better-sqlite3 unavailable (${(e as Error).message}) - skipping.`);
  }
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function makeDB(): any {
  if (!Database) return null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sqlite = new Database(":memory:") as any;
  sqlite.exec(readFileSync(resolve(__dirname, "../../db/schema.sql"), "utf8"));
  sqlite.exec(readFileSync(resolve(__dirname, "../../db/seed.lean.sql"), "utf8"));
  sqlite.pragma("foreign_keys = ON");
  return {
    _sqlite: sqlite,
    prepare(sql: string) {
      return {
        bind(...args: unknown[]) {
          return {
            async first<T = unknown>() {
              return (sqlite.prepare(sql).get(...args) ?? null) as T | null;
            },
            async run() {
              return { success: true, meta: sqlite.prepare(sql).run(...args) };
            },
            async all<T = unknown>() {
              return { results: sqlite.prepare(sql).all(...args) as T[] };
            }
          };
        },
        async first<T = unknown>() {
          return (sqlite.prepare(sql).get() ?? null) as T | null;
        },
        async run() {
          return { success: true, meta: sqlite.prepare(sql).run() };
        },
        async all<T = unknown>() {
          return { results: sqlite.prepare(sql).all() as T[] };
        }
      };
    },
    async exec(sql: string) {
      sqlite.exec(sql);
      return { count: 0, duration: 0 };
    }
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function makeEnv(db: any) {
  const cache = new Map<string, string>();
  return {
    APP_ENV: "test",
    PUBLIC_BASE_URL: "http://localhost",
    JWT_SECRET: "test-secret",
    DB: db,
    TOKENS: {},
    CACHE: {
      async get(key: string) {
        return cache.get(key) ?? null;
      },
      async put(key: string, value: string) {
        cache.set(key, value);
      },
      async delete(key: string) {
        cache.delete(key);
      }
    },
    IMPORTS: {},
    DOCS: {},
    RECEIPTS: {}
  };
}

async function login(env: ReturnType<typeof makeEnv>, loginName = "owner", password = "000000") {
  const res = await app.request(
    "/api/auth/login",
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ login_name: loginName, password })
    },
    env
  );
  const cookie = res.headers.get("set-cookie")?.split(";")[0] ?? "";
  return { res, cookie, body: await res.json() as Record<string, unknown> };
}

function authHeaders(cookie: string) {
  return { "content-type": "application/json", cookie };
}

function addStore(sqlite: { prepare: (sql: string) => { run: (...args: unknown[]) => void } }, id: string) {
  sqlite.prepare(
    `INSERT INTO stores
       (id, entity_id, code, display_name, service_category, address_line1, postal_code, status, default_gst_mode)
     VALUES (?, 'ent_main', ?, ?, 'both', 'Singapore', '000000', 'active', 'inclusive')`
  ).run(id, id.toUpperCase(), id);
}

async function addUser(
  sqlite: { prepare: (sql: string) => { run: (...args: unknown[]) => void } },
  input: { id: string; login: string; password: string; role: string; stores: string[] }
) {
  sqlite.prepare(
    `INSERT INTO users
       (id, login_name, display_name, password_hash, status, password_changed_at, session_version)
     VALUES (?, ?, ?, ?, 'active', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 0)`
  ).run(input.id, input.login, input.login, await hashPassword(input.password));
  sqlite.prepare(
    "INSERT INTO user_roles (id, user_id, role, scope_type) VALUES (?, ?, ?, 'group')"
  ).run(`role_${input.id}`, input.id, input.role);
  for (const store of input.stores) {
    sqlite.prepare(
      "INSERT INTO user_store_access (id, user_id, store_id, access_level) VALUES (?, ?, ?, 'manage')"
    ).run(`usa_${input.id}_${store}`, input.id, store);
  }
}

describe("Lean API security regressions", () => {
  it("does not accept forged x-user-role headers without a valid JWT", async () => {
    const db = makeDB();
    if (!db) return;
    const env = makeEnv(db);

    const res = await app.request(
      "/api/staff",
      { headers: { "x-user-id": "usr_owner", "x-user-role": "owner" } },
      env
    );

    expect(res.status).toBe(401);
  });

  it("preserves area_manager and all store scopes across JWT round trip", async () => {
    const db = makeDB();
    if (!db) return;
    const env = makeEnv(db);
    const sqlite = db._sqlite;
    addStore(sqlite, "store_a");
    addStore(sqlite, "store_b");
    await addUser(sqlite, {
      id: "usr_area",
      login: "area",
      password: "AreaPass!123",
      role: "area_manager",
      stores: ["store_a", "store_b"]
    });
    sqlite.prepare(
      "INSERT INTO customers (id, display_name, home_store_id, source, status) VALUES (?, ?, ?, 'manual', 'active')"
    ).run("cust_a", "Alice A", "store_a");
    sqlite.prepare(
      "INSERT INTO customers (id, display_name, home_store_id, source, status) VALUES (?, ?, ?, 'manual', 'active')"
    ).run("cust_b", "Betty B", "store_b");

    const { res, cookie, body } = await login(env, "area", "AreaPass!123");
    expect(res.status).toBe(200);
    expect(body.lean_role).toBe("area_manager");
    expect((body.session as { storeIds: string[] }).storeIds).toEqual(["store_a", "store_b"]);

    const scoped = await app.request(
      "/api/customers?store_id=store_b",
      { headers: authHeaders(cookie) },
      env
    );
    expect(scoped.status).toBe(200);
    const scopedBody = await scoped.json() as { customers: Array<{ id: string }> };
    expect(scopedBody.customers.map((c) => c.id)).toEqual(["cust_b"]);
  });

  it("blocks cross-store customer and staff reads", async () => {
    const db = makeDB();
    if (!db) return;
    const env = makeEnv(db);
    const sqlite = db._sqlite;
    addStore(sqlite, "store_a");
    addStore(sqlite, "store_b");
    await addUser(sqlite, {
      id: "usr_mgr_a",
      login: "manager_a",
      password: "ManagerA!123",
      role: "store_manager",
      stores: ["store_a"]
    });
    sqlite.prepare(
      "INSERT INTO customers (id, display_name, home_store_id, source, status) VALUES (?, ?, ?, 'manual', 'active')"
    ).run("cust_b", "Private B", "store_b");
    sqlite.prepare(
      `INSERT INTO staff
         (id, staff_no, preferred_name, nationality, residency_status, primary_store_id, status)
       VALUES ('staff_a', 'A', 'Staff A', 'SG', 'citizen', 'store_a', 'active')`
    ).run();
    sqlite.prepare(
      `INSERT INTO staff
         (id, staff_no, preferred_name, nationality, residency_status, primary_store_id, status)
       VALUES ('staff_b', 'B', 'Staff B', 'SG', 'citizen', 'store_b', 'active')`
    ).run();

    const { cookie } = await login(env, "manager_a", "ManagerA!123");
    const customer = await app.request("/api/customers/cust_b", { headers: authHeaders(cookie) }, env);
    expect(customer.status).toBe(403);

    const staff = await app.request("/api/staff", { headers: authHeaders(cookie) }, env);
    expect(staff.status).toBe(200);
    const staffBody = await staff.json() as { staff: Array<{ id: string }> };
    expect(staffBody.staff.map((s) => s.id)).toEqual(["staff_a"]);
  });

  it("reset password returns a random temporary password and invalidates the old session", async () => {
    const db = makeDB();
    if (!db) return;
    const env = makeEnv(db);
    const { cookie } = await login(env);

    const reset = await app.request(
      "/api/users/usr_owner/reset-password",
      { method: "POST", headers: authHeaders(cookie) },
      env
    );
    expect(reset.status).toBe(200);
    const resetBody = await reset.json() as { temporary_password: string };
    expect(resetBody.temporary_password).not.toBe("000000");
    expect(resetBody.temporary_password.length).toBeGreaterThanOrEqual(10);

    const me = await app.request("/api/auth/me", { headers: authHeaders(cookie) }, env);
    expect(me.status).toBe(401);
  });

  it("rejects bulk password field assignment on user updates", async () => {
    const db = makeDB();
    if (!db) return;
    const env = makeEnv(db);
    const { cookie } = await login(env);

    const res = await app.request(
      "/api/users/usr_owner",
      {
        method: "PATCH",
        headers: authHeaders(cookie),
        body: JSON.stringify({ password_hash: "attacker-controlled-hash" })
      },
      env
    );

    expect(res.status).toBe(422);
    const body = await res.json() as { error: string };
    expect(body.error).toBe("PASSWORD_FIELDS_FORBIDDEN");
  });

  it("locks login after repeated bad passwords", async () => {
    const db = makeDB();
    if (!db) return;
    const env = makeEnv(db);

    let lastStatus = 0;
    for (let i = 0; i < 10; i++) {
      const res = await app.request(
        "/api/auth/login",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ login_name: "owner", password: "bad-password" })
        },
        env
      );
      lastStatus = res.status;
    }
    expect(lastStatus).toBe(429);

    const locked = await app.request(
      "/api/auth/login",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ login_name: "owner", password: "000000" })
      },
      env
    );
    expect(locked.status).toBe(429);
  });
});
