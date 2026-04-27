/**
 * Phase 3 P0 #2 · Login rate-limit / lockout.
 *
 * Verifies:
 *   - After 10 failed attempts within the 5-minute window, the 11th
 *     attempt returns 429 TOO_MANY_ATTEMPTS with a Retry-After header,
 *     regardless of which login_name was tried (same key = same IP).
 *   - A successful login clears the bucket for that login_name + IP.
 *   - Bucket counter is per-(login_name, ip_hash) so different IPs don't
 *     leak state into each other.
 *
 * Uses the same better-sqlite3 + KV-fake pattern as audit.test.ts so no
 * Miniflare is required.
 */

import { describe, expect, it, beforeAll } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Hono } from "hono";
import type { Env } from "../../src/types";
import { handleLogin } from "../../src/auth/handlers";

const TEST_JWT_SECRET = "lockout-test-secret";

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

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let Database: any;

beforeAll(async () => {
  try {
    Database = (await import("better-sqlite3")).default;
    const probe = new Database(":memory:");
    probe.close();
  } catch (e) {
    console.warn(
      `[lockout.test] better-sqlite3 unavailable (${(e as Error).message}) — skipping`
    );
    Database = null;
  }
});

async function attemptLogin(
  app: Hono<{ Bindings: Env }>,
  env: Env,
  login_name: string,
  password: string,
  ip: string = "9.9.9.9"
): Promise<Response> {
  return app.request(
    "/auth/login",
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "cf-connecting-ip": ip,
        "user-agent": "vitest"
      },
      body: JSON.stringify({ login_name, password })
    },
    env,
    mkExecutionCtx()
  );
}

function buildApp(env: Env) {
  const app = new Hono<{ Bindings: Env }>();
  app.post("/auth/login", handleLogin);
  return app;
}

describe("Phase 3 P0 #2 · login lockout after 10 failed attempts", () => {
  it("11th attempt is blocked with 429 + Retry-After; 10th is still 401", async () => {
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
    const app = buildApp(env);

    // 10 consecutive 401s (user doesn't exist — same code path populates
    // the lockout bucket).
    const statuses: number[] = [];
    for (let i = 0; i < 10; i++) {
      const res = await attemptLogin(app, env, "alice", `wrong-${i}`);
      statuses.push(res.status);
      // Yield so the waitUntil(recordFailure) can flush the KV bucket
      await new Promise((r) => setTimeout(r, 5));
    }
    expect(statuses).toEqual(Array(10).fill(401));

    // 11th should be 429 with Retry-After
    const blocked = await attemptLogin(app, env, "alice", "wrong-11");
    expect(blocked.status).toBe(429);
    const retryAfter = blocked.headers.get("Retry-After");
    expect(retryAfter).not.toBeNull();
    expect(Number(retryAfter)).toBeGreaterThan(0);
    expect(Number(retryAfter)).toBeLessThanOrEqual(5 * 60);
    const body = (await blocked.json()) as { ok: boolean; error: string };
    expect(body.ok).toBe(false);
    expect(body.error).toBe("TOO_MANY_ATTEMPTS");
  });

  it("different IP on same login_name does NOT share the bucket", async () => {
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
    const app = buildApp(env);

    // Fill bucket from IP A
    for (let i = 0; i < 10; i++) {
      await attemptLogin(app, env, "alice", `x${i}`, "10.0.0.1");
      await new Promise((r) => setTimeout(r, 5));
    }
    const blockedA = await attemptLogin(app, env, "alice", "again", "10.0.0.1");
    expect(blockedA.status).toBe(429);

    // Fresh IP B — should still get 401 (not 429) on first attempt
    const freshB = await attemptLogin(app, env, "alice", "badpw", "10.0.0.2");
    expect(freshB.status).toBe(401);
  });

  it("successful login clears the bucket", async () => {
    if (!Database) return;
    const DB = makeDB(Database);
    const CACHE = makeKV();

    // Seed a real user with valid credentials
    const { hashPassword } = await import("../../src/auth/pbkdf2");
    const hash = await hashPassword("correct-horse");
    DB._sqlite
      .prepare(
        `INSERT INTO sys_users (id, login_name, password_hash, status)
         VALUES ('u-bob', 'bob', ?, 'active')`
      )
      .run(hash);
    DB._sqlite
      .prepare(
        `INSERT INTO sys_user_roles (user_id, role_id) VALUES ('u-bob', 'staff')`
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
    const app = buildApp(env);

    // Tank the bucket with 5 failed attempts (under threshold but
    // accumulated in KV).
    for (let i = 0; i < 5; i++) {
      await attemptLogin(app, env, "bob", "wrong", "8.8.8.8");
      await new Promise((r) => setTimeout(r, 5));
    }
    // Verify bucket present
    expect(CACHE._store.size).toBeGreaterThan(0);

    // Now login successfully
    const ok = await attemptLogin(app, env, "bob", "correct-horse", "8.8.8.8");
    expect(ok.status).toBe(200);

    // Give the clearBucket waitUntil a moment to land
    await new Promise((r) => setTimeout(r, 20));

    // Bucket for this (login, ip_hash) must be gone
    const remaining = Array.from(CACHE._store.keys()).filter((k) =>
      k.startsWith("auth:login:bob:")
    );
    expect(remaining.length).toBe(0);

    // And failed_login_count reset in sys_users
    const row = DB._sqlite
      .prepare("SELECT failed_login_count FROM sys_users WHERE id='u-bob'")
      .get() as { failed_login_count: number };
    expect(row.failed_login_count).toBe(0);
  });

  it("case-insensitive login_name maps to the same bucket key", async () => {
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
    const app = buildApp(env);

    // 10 attempts with mixed-case — should all funnel into the same bucket
    for (let i = 0; i < 5; i++) await attemptLogin(app, env, "Carol", `x${i}`);
    for (let i = 0; i < 5; i++) await attemptLogin(app, env, "CAROL", `y${i}`);
    await new Promise((r) => setTimeout(r, 20));

    const blocked = await attemptLogin(app, env, "carol", "still-bad");
    expect(blocked.status).toBe(429);
  });
});
