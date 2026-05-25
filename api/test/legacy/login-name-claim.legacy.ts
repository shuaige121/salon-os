/**
 * P5-A2 · Regression: `handleLogin` must include the `name` claim in both
 * the signed JWT and the JSON response body.
 *
 * Rationale: the web sidebar topbar + dashboard greeting now read
 * `session.name` (via the `x-user-name` header / `/auth/me` echo). If a
 * future refactor strips `name` from the JWT payload or the response shape
 * the front-end falls back to a blank pill / generic greeting — a silent
 * regression that this test catches.
 *
 * Two cases:
 *   1. User has an `emp_employees` row → name = emp.display_name.
 *   2. User has NO linked employee row → name = login_name fallback
 *      (matches `displayName = user.emp_name || user.login_name` in handler).
 */

import { describe, expect, it, beforeAll } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Hono } from "hono";
import type { Env } from "../../src/types";
import { handleLogin } from "../../src/auth/handlers";
import { verifyJwt } from "../../src/auth/jwt";
import { hashPassword } from "../../src/auth/pbkdf2";

const TEST_JWT_SECRET = "name-claim-test-secret";

function mkExecutionCtx(): ExecutionContext {
  const pending: Promise<unknown>[] = [];
  return {
    waitUntil(p: Promise<unknown>) {
      pending.push(p);
    },
    passThroughOnException() {
      /* noop */
    }
  } as unknown as ExecutionContext;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function makeDB(Database: any) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sqlite = new Database(":memory:") as any;
  const schema = readFileSync(
    resolve(__dirname, "../../db/schema.sql"),
    "utf8"
  );
  sqlite.exec(schema);
  sqlite.exec(`
    INSERT OR IGNORE INTO sys_roles (id, name, rank)
      VALUES ('boss', 'Boss', 100);
    INSERT OR IGNORE INTO sys_roles (id, name, rank)
      VALUES ('staff', 'Staff', 10);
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
        }
      };
      return prep;
    },
    async exec(sql: string) {
      sqlite.exec(sql);
      return { count: 0, duration: 0 };
    }
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function makeKV(): any {
  const store = new Map<string, string>();
  return {
    async get(k: string) {
      return store.get(k) ?? null;
    },
    async put(k: string, v: string) {
      store.set(k, v);
    },
    async delete(k: string) {
      store.delete(k);
    },
    _store: store
  };
}

function mkEnv(
  DB: ReturnType<typeof makeDB>,
  CACHE: ReturnType<typeof makeKV>
): Env {
  return {
    APP_ENV: "test",
    PUBLIC_BASE_URL: "http://localhost",
    TOKENS: {} as never,
    CACHE,
    IMPORTS: {} as never,
    DOCS: {} as never,
    RECEIPTS: {} as never,
    DB,
    JWT_SECRET: TEST_JWT_SECRET
  } as unknown as Env;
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
      `[login-name-claim.test] better-sqlite3 unavailable (${(e as Error).message}) — skipping`
    );
    Database = null;
  }
});

async function attemptLogin(
  app: Hono<{ Bindings: Env }>,
  env: Env,
  login_name: string,
  password: string
): Promise<Response> {
  return app.request(
    "/auth/login",
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "cf-connecting-ip": "127.0.0.1",
        "user-agent": "vitest"
      },
      body: JSON.stringify({ login_name, password })
    },
    env,
    mkExecutionCtx()
  );
}

async function seedBossWithEmployee(
  DB: ReturnType<typeof makeDB>,
  id: string,
  login: string,
  password: string,
  displayName: string
) {
  const hash = await hashPassword(password);
  DB._sqlite
    .prepare(
      `INSERT INTO org_entities (id, uen, legal_name, entity_type)
         VALUES ('ent-1', 'UEN-1', 'Test Ent', 'pte_ltd')`
    )
    .run();
  DB._sqlite
    .prepare(
      `INSERT INTO org_stores
         (id, tenant_id, legacy_id, entity_id, display_name, service_category, status)
       VALUES ('store-1', 'dan_hana_group', 'store-1', 'ent-1', 'Test Store', 'hair', 'active')`
    )
    .run();
  DB._sqlite
    .prepare(
      `INSERT INTO emp_employees
         (id, display_name, name_normalized, status, home_store_id)
       VALUES ('emp-1', ?, ?, 'active', 'store-1')`
    )
    .run(displayName, displayName.toLowerCase());
  DB._sqlite
    .prepare(
      `INSERT INTO sys_users
         (id, login_name, password_hash, status, employee_id, password_changed_at)
       VALUES (?, ?, ?, 'active', 'emp-1', '2026-01-01T00:00:00Z')`
    )
    .run(id, login, hash);
  DB._sqlite
    .prepare(`INSERT INTO sys_user_roles (user_id, role_id) VALUES (?, ?)`)
    .run(id, "boss");
}

async function seedStaffNoEmployee(
  DB: ReturnType<typeof makeDB>,
  id: string,
  login: string,
  password: string
) {
  const hash = await hashPassword(password);
  DB._sqlite
    .prepare(
      `INSERT INTO sys_users
         (id, login_name, password_hash, status, password_changed_at)
       VALUES (?, ?, ?, 'active', '2026-01-01T00:00:00Z')`
    )
    .run(id, login, hash);
  DB._sqlite
    .prepare(`INSERT INTO sys_user_roles (user_id, role_id) VALUES (?, ?)`)
    .run(id, "staff");
}

function buildApp() {
  const app = new Hono<{ Bindings: Env }>();
  app.post("/auth/login", handleLogin);
  return app;
}

type LoginOkBody = {
  ok: true;
  mustChangePassword: boolean;
  session: {
    userId: string;
    role: string;
    name: string;
    login_name: string;
    storeId: string | null;
    entityIds: string[];
  };
  token: string;
};

describe("P5-A2 · handleLogin emits `name` in JWT payload and response body", () => {
  it("employee-linked user → name = emp_employees.display_name", async () => {
    if (!Database) return;
    const DB = makeDB(Database);
    const CACHE = makeKV();
    const env = mkEnv(DB, CACHE);
    const app = buildApp();

    await seedBossWithEmployee(DB, "u-boss", "boss", "hunter2X", "Joe Chow");

    const res = await attemptLogin(app, env, "boss", "hunter2X");
    expect(res.status).toBe(200);
    const body = (await res.json()) as LoginOkBody;
    expect(body.ok).toBe(true);
    expect(body.session.name).toBe("Joe Chow");

    const payload = await verifyJwt(body.token, TEST_JWT_SECRET);
    expect(payload).not.toBeNull();
    expect(payload!.name).toBe("Joe Chow");
    expect(payload!.role).toBe("boss");
    expect(payload!.login_name).toBe("boss");
  });

  it("user without employee row → name = login_name fallback", async () => {
    if (!Database) return;
    const DB = makeDB(Database);
    const CACHE = makeKV();
    const env = mkEnv(DB, CACHE);
    const app = buildApp();

    await seedStaffNoEmployee(DB, "u-yg", "yuangong", "hunter2X");

    const res = await attemptLogin(app, env, "yuangong", "hunter2X");
    expect(res.status).toBe(200);
    const body = (await res.json()) as LoginOkBody;
    expect(body.session.name).toBe("yuangong");

    const payload = await verifyJwt(body.token, TEST_JWT_SECRET);
    expect(payload!.name).toBe("yuangong");
    expect(payload!.role).toBe("staff");
  });
});
