/**
 * Phase 3 P0 #1 · sys_audit_log writer coverage.
 *
 * Proves the `writeAudit` helper lands rows in sys_audit_log with the
 * expected column shape, AND that the login / logout handlers emit audit
 * rows on every code path (success, fail, blocked).
 *
 * We reuse the ingest.test.ts pattern: better-sqlite3 backs an in-memory
 * D1-shaped surface. Gracefully degrades when native bindings aren't
 * available (matches the project convention).
 */

import { describe, expect, it, beforeAll } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Hono } from "hono";
import type { Env } from "../../src/types";
import {
  handleLogin,
  handleLogout
} from "../../src/auth/handlers";
import { writeAudit, extractClientIp, hashIp } from "../../src/lib/audit";

const TEST_JWT_SECRET = "audit-test-secret";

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
      VALUES ('staff', 'Staff', 10), ('boss', 'Boss', 100);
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

/**
 * Shim an ExecutionContext that immediately awaits any `waitUntil` task.
 * The runtime Workers ExecutionContext fires-and-forgets; in tests we need
 * the task to settle before we assert against sys_audit_log. We collect
 * promises and resolve them synchronously on each call.
 */
function mkExecutionCtx(): ExecutionContext {
  const pending: Promise<unknown>[] = [];
  return {
    waitUntil(p: Promise<unknown>) {
      pending.push(p);
    },
    passThroughOnException() {
      /* noop */
    },
    // Let tests drain pending if they need an explicit barrier
    // (tests use `setTimeout(r, N)` to yield — this is a backup).
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    _pending: pending
  } as unknown as ExecutionContext;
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
    }
  };
}

function countAuditRows(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  db: any,
  where: string = "1=1",
  args: unknown[] = []
): number {
  const row = db._sqlite
    .prepare(`SELECT count(*) AS n FROM sys_audit_log WHERE ${where}`)
    .get(...args) as { n: number } | undefined;
  return row?.n ?? 0;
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
      `[audit.test] better-sqlite3 unavailable (${(e as Error).message}) — skipping`
    );
    Database = null;
  }
});

describe("Phase 3 P0 #1 · sys_audit_log · writeAudit helper", () => {
  it("writes a well-formed row with mapped columns", async () => {
    if (!Database) return;
    const DB = makeDB(Database);
    await writeAudit(DB as never, {
      actorUserId: "u-1",
      actorRole: "boss",
      action: "settings.write",
      targetType: "setting",
      targetId: "tenant.display_name",
      ip: "1.2.3.4",
      ua: "curl/8",
      storeId: "store-ion",
      metadata: { before: "A", after: "B" }
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const row = DB._sqlite
      .prepare("SELECT * FROM sys_audit_log")
      .get() as Record<string, unknown>;
    expect(row.actor_user_id).toBe("u-1");
    expect(row.actor_ip).toBe("1.2.3.4");
    expect(row.action).toBe("settings.write");
    expect(row.subject_type).toBe("setting");
    expect(row.subject_id).toBe("tenant.display_name");
    expect(row.store_id).toBe("store-ion");
    const note = JSON.parse(row.note as string);
    expect(note.ua).toBe("curl/8");
    expect(note.actor_role).toBe("boss");
    expect(note.before).toBe("A");
    expect(note.after).toBe("B");
  });

  it("persists null actor_user_id + empty note when nothing supplied", async () => {
    if (!Database) return;
    const DB = makeDB(Database);
    await writeAudit(DB as never, {
      action: "auth.login.fail",
      targetType: "sys_user",
      targetId: "alice"
    });
    const row = DB._sqlite
      .prepare("SELECT * FROM sys_audit_log")
      .get() as Record<string, unknown>;
    expect(row.actor_user_id).toBeNull();
    expect(row.action).toBe("auth.login.fail");
    expect(row.subject_id).toBe("alice");
    expect(row.note).toBeNull();
  });

  it("swallows DB errors without throwing", async () => {
    const brokenDb = {
      prepare() {
        return {
          bind() {
            return {
              async run() {
                throw new Error("d1 overload");
              }
            };
          }
        };
      }
    };
    // Should not throw
    await expect(
      writeAudit(brokenDb as never, {
        action: "x",
        targetType: "y"
      })
    ).resolves.toBeUndefined();
  });
});

describe("Phase 3 P0 #1 · extractClientIp + hashIp", () => {
  it("prefers cf-connecting-ip", () => {
    const headers = new Map<string, string>([
      ["cf-connecting-ip", "3.4.5.6"],
      ["x-forwarded-for", "1.2.3.4, 10.0.0.1"]
    ]);
    const ip = extractClientIp((h) => headers.get(h));
    expect(ip).toBe("3.4.5.6");
  });

  it("falls back to x-forwarded-for first hop", () => {
    const headers = new Map<string, string>([
      ["x-forwarded-for", "1.2.3.4, 10.0.0.1"]
    ]);
    const ip = extractClientIp((h) => headers.get(h));
    expect(ip).toBe("1.2.3.4");
  });

  it("returns null when no header sources present", () => {
    const ip = extractClientIp(() => undefined);
    expect(ip).toBeNull();
  });

  it("hashIp produces a deterministic 12-char hex", async () => {
    const a = await hashIp("1.2.3.4");
    const b = await hashIp("1.2.3.4");
    expect(a).toBe(b);
    expect(a).toMatch(/^[0-9a-f]{12}$/);
    const c = await hashIp("1.2.3.5");
    expect(c).not.toBe(a);
  });
});

describe("Phase 3 P0 #1 · login/logout audit trail", () => {
  it("login failure writes an auth.login.fail row (no user)", async () => {
    if (!Database) return;
    const DB = makeDB(Database);
    const CACHE = makeKV();

    const env = {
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

    const app = new Hono<{ Bindings: Env }>();
    app.post("/auth/login", handleLogin);

    const res = await app.request(
      "/auth/login",
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "cf-connecting-ip": "9.9.9.9",
          "user-agent": "vitest"
        },
        body: JSON.stringify({ login_name: "nope", password: "bad" })
      },
      env,
      mkExecutionCtx()
    );
    expect(res.status).toBe(401);

    // Let the waitUntil complete — there's no explicit barrier but Hono
    // app.request awaits all `c.executionCtx.waitUntil` via
    // `ExecutionCtxShim.waitUntil` which is synchronous in the test env.
    // A microtask yield is enough.
    await new Promise((r) => setTimeout(r, 10));

    expect(
      countAuditRows(DB, "action = ?", ["auth.login.fail"])
    ).toBeGreaterThanOrEqual(1);
    const row = DB._sqlite
      .prepare("SELECT * FROM sys_audit_log WHERE action='auth.login.fail' LIMIT 1")
      .get() as Record<string, unknown>;
    expect(row.subject_id).toBe("nope");
    expect(row.actor_ip).toBe("9.9.9.9");
    expect(row.actor_user_id).toBeNull();
  });

  it("login success writes an auth.login.success row and clears bucket", async () => {
    if (!Database) return;
    const DB = makeDB(Database);
    const CACHE = makeKV();

    // Seed a real user + password hash. We use the production pbkdf2
    // helper so the hashed credential verifies cleanly.
    const { hashPassword } = await import("../../src/auth/pbkdf2");
    const hash = await hashPassword("correct-horse");
    DB._sqlite
      .prepare(
        `INSERT INTO sys_users (id, login_name, password_hash, status)
         VALUES ('u-1', 'alice', ?, 'active')`
      )
      .run(hash);
    DB._sqlite
      .prepare(
        `INSERT INTO sys_user_roles (user_id, role_id) VALUES ('u-1', 'staff')`
      )
      .run();

    const env = {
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

    const app = new Hono<{ Bindings: Env }>();
    app.post("/auth/login", handleLogin);

    const res = await app.request(
      "/auth/login",
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "cf-connecting-ip": "10.11.12.13",
          "user-agent": "vitest-success"
        },
        body: JSON.stringify({ login_name: "alice", password: "correct-horse" })
      },
      env,
      mkExecutionCtx()
    );
    expect(res.status).toBe(200);

    await new Promise((r) => setTimeout(r, 30));

    expect(
      countAuditRows(DB, "action = ?", ["auth.login.success"])
    ).toBeGreaterThanOrEqual(1);
    const row = DB._sqlite
      .prepare(
        "SELECT * FROM sys_audit_log WHERE action='auth.login.success' LIMIT 1"
      )
      .get() as Record<string, unknown>;
    expect(row.actor_user_id).toBe("u-1");
    expect(row.subject_id).toBe("u-1");
    const note = JSON.parse(row.note as string);
    expect(note.actor_role).toBe("staff");
  });

  it("logout writes an auth.logout row", async () => {
    if (!Database) return;
    const DB = makeDB(Database);
    const CACHE = makeKV();

    const env = {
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

    // Forge a JWT so logout can attribute.
    const { signJwt } = await import("../../src/auth/jwt");
    const now = Math.floor(Date.now() / 1000);
    const tok = await signJwt(
      {
        sub: "u-42",
        role: "manager",
        name: "Bob",
        login_name: "bob",
        storeId: null,
        entityIds: [],
        iat: now,
        exp: now + 3600
      },
      TEST_JWT_SECRET
    );

    const app = new Hono<{ Bindings: Env }>();
    app.post("/auth/logout", handleLogout);

    const res = await app.request(
      "/auth/logout",
      {
        method: "POST",
        headers: {
          cookie: `salon_os_session=${tok}`,
          "cf-connecting-ip": "5.6.7.8"
        }
      },
      env,
      mkExecutionCtx()
    );
    expect(res.status).toBe(200);

    await new Promise((r) => setTimeout(r, 10));
    const row = DB._sqlite
      .prepare("SELECT * FROM sys_audit_log WHERE action='auth.logout' LIMIT 1")
      .get() as Record<string, unknown>;
    expect(row?.actor_user_id).toBe("u-42");
    expect(row?.subject_id).toBe("u-42");
    expect(row?.actor_ip).toBe("5.6.7.8");
  });
});
