/**
 * C8-D · Password policy (initial `000000` + force-change-on-first-login +
 * admin reset).
 *
 * Exercises the 9 acceptance criteria:
 *   (a) First login with password_changed_at=NULL → mustChangePassword flag.
 *   (b) /auth/password/change with valid current → updates hash + stamps
 *       password_changed_at.
 *   (c) /auth/password/change with wrong current → 400 INVALID_CURRENT.
 *   (d) /auth/password/change with new=='000000' → 400 NEW_IS_INITIAL.
 *   (e) /auth/password/change with new==current → 400 SAME_AS_CURRENT.
 *   (f) Admin reset: boss resets another user → hash=PBKDF2('000000') +
 *       password_changed_at=NULL + audit row.
 *   (g) Admin reset self → 400 CANNOT_RESET_SELF.
 *   (h) Non-boss attempts admin reset → 403 ROLE_FORBIDDEN.
 *   (i) Temporary session (purpose='password-change') blocked on stats
 *       route → 403 MUST_CHANGE_PASSWORD.
 *
 * Harness pattern mirrors login-lockout.test.ts and auth-me.test.ts —
 * better-sqlite3 in :memory: with a D1-shim, plus a fake KV. No Miniflare.
 */
import { describe, expect, it, beforeAll } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Hono } from "hono";
import type { Env } from "../../src/types";
import {
  handleLogin,
  handlePasswordChange,
  handleAdminResetPassword
} from "../../src/auth/handlers";
import { signJwt } from "../../src/auth/jwt";
import { hashPassword, verifyPassword } from "../../src/auth/pbkdf2";
import { requirePermission } from "../../src/middleware/rbac";
import { handleStats } from "../../src/routes/stats";

const TEST_JWT_SECRET = "c8d-password-policy-test-secret";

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
  // Seed a staff role so handleLogin can resolve roles for u-bob/u-alice.
  sqlite.exec(`
    INSERT OR IGNORE INTO sys_roles (id, name, rank)
      VALUES ('staff', 'Staff', 10);
    INSERT OR IGNORE INTO sys_roles (id, name, rank)
      VALUES ('boss', 'Boss', 100);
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
      `[c8d.test] better-sqlite3 unavailable (${(e as Error).message}) — skipping`
    );
    Database = null;
  }
});

function mkEnv(DB: ReturnType<typeof makeDB>, CACHE: ReturnType<typeof makeKV>): Env {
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

function buildLoginApp() {
  const app = new Hono<{ Bindings: Env }>();
  app.post("/auth/login", handleLogin);
  return app;
}

function buildChangePwApp() {
  const app = new Hono<{ Bindings: Env }>();
  app.post("/auth/password/change", handlePasswordChange);
  return app;
}

function buildAdminResetApp() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const app = new Hono<{ Bindings: Env; Variables: any }>();
  app.post(
    "/admin/users/:userId/reset-password",
    requirePermission("users:admin"),
    handleAdminResetPassword
  );
  return app;
}

function buildStatsApp() {
  // Used for AC (i) — hitting a gated route with a temp-session cookie.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const app = new Hono<{ Bindings: Env; Variables: any }>();
  app.get("/api/stats", requirePermission("stats:read"), handleStats);
  return app;
}

// Seed a staff user on `000000` (password_changed_at NULL) plus an empty
// scope row so handleLogin's JWT doesn't blow up on role resolution.
async function seedInitialUser(
  DB: ReturnType<typeof makeDB>,
  id: string,
  login_name: string,
  role: "staff" | "boss" = "staff"
): Promise<void> {
  const hash = await hashPassword("000000");
  DB._sqlite
    .prepare(
      `INSERT INTO sys_users (id, login_name, password_hash, status, password_changed_at)
       VALUES (?, ?, ?, 'active', NULL)`
    )
    .run(id, login_name, hash);
  DB._sqlite
    .prepare(`INSERT INTO sys_user_roles (user_id, role_id) VALUES (?, ?)`)
    .run(id, role);
}

// Seed a user whose password has been rotated (password_changed_at set)
// with a caller-supplied password. Role defaults to staff.
async function seedFullUser(
  DB: ReturnType<typeof makeDB>,
  id: string,
  login_name: string,
  password: string,
  role: "staff" | "boss" = "staff"
): Promise<void> {
  const hash = await hashPassword(password);
  DB._sqlite
    .prepare(
      `INSERT INTO sys_users (id, login_name, password_hash, status, password_changed_at)
       VALUES (?, ?, ?, 'active', '2026-04-01T00:00:00Z')`
    )
    .run(id, login_name, hash);
  DB._sqlite
    .prepare(`INSERT INTO sys_user_roles (user_id, role_id) VALUES (?, ?)`)
    .run(id, role);
}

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

// Extract the Set-Cookie's `salon_os_session` value from a response.
function extractSessionCookie(res: Response): string | null {
  const setCookie = res.headers.get("set-cookie");
  if (!setCookie) return null;
  const match = setCookie.match(/salon_os_session=([^;]+)/);
  return match ? match[1]! : null;
}

async function postChangePassword(
  app: Hono<{ Bindings: Env }>,
  env: Env,
  cookieToken: string,
  body: { currentPassword: string; newPassword: string }
): Promise<Response> {
  return app.request(
    "/auth/password/change",
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: `salon_os_session=${cookieToken}`,
        "cf-connecting-ip": "127.0.0.1",
        "user-agent": "vitest"
      },
      body: JSON.stringify(body)
    },
    env,
    mkExecutionCtx()
  );
}

describe("C8-D · password policy", () => {
  it("(a) first login with password_changed_at=NULL returns mustChangePassword flag", async () => {
    if (!Database) return;
    const DB = makeDB(Database);
    const CACHE = makeKV();
    const env = mkEnv(DB, CACHE);
    await seedInitialUser(DB, "u-alice", "alice");

    const app = buildLoginApp();
    const res = await attemptLogin(app, env, "alice", "000000");

    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      ok: boolean;
      mustChangePassword: boolean;
      token: string;
    };
    expect(body.ok).toBe(true);
    expect(body.mustChangePassword).toBe(true);

    // JWT payload carries the `purpose` marker.
    const parts = body.token.split(".");
    expect(parts.length).toBe(3);
    const payload = JSON.parse(
      Buffer.from(parts[1]!.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString()
    );
    expect(payload.purpose).toBe("password-change");
    // And exp is short (< 10 min).
    expect(payload.exp - payload.iat).toBeLessThanOrEqual(600);
  });

  it("(b) /auth/password/change with valid current updates hash + stamps password_changed_at", async () => {
    if (!Database) return;
    const DB = makeDB(Database);
    const CACHE = makeKV();
    const env = mkEnv(DB, CACHE);
    await seedInitialUser(DB, "u-bob", "bob");

    // Step 1: login with 000000 to get a temp-session cookie.
    const loginApp = buildLoginApp();
    const loginRes = await attemptLogin(loginApp, env, "bob", "000000");
    const token = extractSessionCookie(loginRes);
    expect(token).toBeTruthy();

    // Step 2: hit /auth/password/change with the temp cookie.
    const cpApp = buildChangePwApp();
    const cpRes = await postChangePassword(cpApp, env, token!, {
      currentPassword: "000000",
      newPassword: "NewStrongPw123"
    });
    expect(cpRes.status).toBe(200);
    const cpBody = (await cpRes.json()) as { ok: boolean; token: string };
    expect(cpBody.ok).toBe(true);

    // Row has password_changed_at populated + the new hash verifies.
    const row = DB._sqlite
      .prepare(
        "SELECT password_hash, password_changed_at FROM sys_users WHERE id='u-bob'"
      )
      .get() as { password_hash: string; password_changed_at: string | null };
    expect(row.password_changed_at).not.toBeNull();
    expect(await verifyPassword("NewStrongPw123", row.password_hash)).toBe(true);
    expect(await verifyPassword("000000", row.password_hash)).toBe(false);

    // Newly issued token is a FULL session (no `purpose`) and long-lived.
    const parts = cpBody.token.split(".");
    const newPayload = JSON.parse(
      Buffer.from(parts[1]!.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString()
    );
    expect(newPayload.purpose).toBeUndefined();
    expect(newPayload.exp - newPayload.iat).toBeGreaterThan(86400);
  });

  it("(c) /auth/password/change with wrong current password returns 400 INVALID_CURRENT", async () => {
    if (!Database) return;
    const DB = makeDB(Database);
    const CACHE = makeKV();
    const env = mkEnv(DB, CACHE);
    await seedFullUser(DB, "u-carol", "carol", "CorrectCurrent1");

    const loginApp = buildLoginApp();
    const loginRes = await attemptLogin(loginApp, env, "carol", "CorrectCurrent1");
    const token = extractSessionCookie(loginRes);

    const cpApp = buildChangePwApp();
    const res = await postChangePassword(cpApp, env, token!, {
      currentPassword: "WrongCurrent1",
      newPassword: "BrandNewPw1"
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { ok: boolean; error: string };
    expect(body.ok).toBe(false);
    expect(body.error).toBe("INVALID_CURRENT");
  });

  it("(d) /auth/password/change rejects newPassword === '000000'", async () => {
    if (!Database) return;
    const DB = makeDB(Database);
    const CACHE = makeKV();
    const env = mkEnv(DB, CACHE);
    await seedFullUser(DB, "u-dave", "dave", "DaveCurrentPw1");

    const loginApp = buildLoginApp();
    const loginRes = await attemptLogin(loginApp, env, "dave", "DaveCurrentPw1");
    const token = extractSessionCookie(loginRes);

    const cpApp = buildChangePwApp();
    const res = await postChangePassword(cpApp, env, token!, {
      currentPassword: "DaveCurrentPw1",
      newPassword: "000000"
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { ok: boolean; error: string };
    expect(body.error).toBe("NEW_IS_INITIAL");
  });

  it("(e) /auth/password/change rejects new == current", async () => {
    if (!Database) return;
    const DB = makeDB(Database);
    const CACHE = makeKV();
    const env = mkEnv(DB, CACHE);
    await seedFullUser(DB, "u-eve", "eve", "EveSameRejection1");

    const loginApp = buildLoginApp();
    const loginRes = await attemptLogin(loginApp, env, "eve", "EveSameRejection1");
    const token = extractSessionCookie(loginRes);

    const cpApp = buildChangePwApp();
    const res = await postChangePassword(cpApp, env, token!, {
      currentPassword: "EveSameRejection1",
      newPassword: "EveSameRejection1"
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { ok: boolean; error: string };
    expect(body.error).toBe("SAME_AS_CURRENT");
  });

  it("(f) boss admin reset resets target user to '000000' + clears password_changed_at", async () => {
    if (!Database) return;
    const DB = makeDB(Database);
    const CACHE = makeKV();
    const env = mkEnv(DB, CACHE);
    await seedFullUser(DB, "u-boss", "boss", "BossCurrentPw1", "boss");
    await seedFullUser(DB, "u-target", "target", "TargetCurrentPw1");

    // Mint a full-session boss JWT directly (skip login flow).
    const now = Math.floor(Date.now() / 1000);
    const bossToken = await signJwt(
      {
        sub: "u-boss",
        role: "boss",
        name: "Boss",
        login_name: "boss",
        storeId: null,
        entityIds: [],
        iat: now,
        exp: now + 3600
      },
      TEST_JWT_SECRET
    );

    const app = buildAdminResetApp();
    const res = await app.request(
      "/admin/users/u-target/reset-password",
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${bossToken}`,
          "content-type": "application/json",
          "cf-connecting-ip": "127.0.0.1"
        }
      },
      env,
      mkExecutionCtx()
    );

    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      ok: boolean;
      resetUserId: string;
      initialPassword: string;
    };
    expect(body.ok).toBe(true);
    expect(body.resetUserId).toBe("u-target");
    expect(body.initialPassword).toBe("000000");

    // Target row: hash verifies 000000, password_changed_at is NULL.
    const row = DB._sqlite
      .prepare(
        "SELECT password_hash, password_changed_at, failed_login_count, locked_until FROM sys_users WHERE id='u-target'"
      )
      .get() as {
        password_hash: string;
        password_changed_at: string | null;
        failed_login_count: number;
        locked_until: string | null;
      };
    expect(await verifyPassword("000000", row.password_hash)).toBe(true);
    expect(row.password_changed_at).toBeNull();
    expect(row.failed_login_count).toBe(0);
    expect(row.locked_until).toBeNull();

    // Audit row emitted.
    const audit = DB._sqlite
      .prepare(
        "SELECT action, actor_user_id, subject_id FROM sys_audit_log WHERE action = 'auth.password.reset.by_admin'"
      )
      .all() as Array<{
        action: string;
        actor_user_id: string;
        subject_id: string;
      }>;
    expect(audit.length).toBe(1);
    expect(audit[0]!.actor_user_id).toBe("u-boss");
    expect(audit[0]!.subject_id).toBe("u-target");
  });

  it("(g) admin reset on SELF returns 400 CANNOT_RESET_SELF", async () => {
    if (!Database) return;
    const DB = makeDB(Database);
    const CACHE = makeKV();
    const env = mkEnv(DB, CACHE);
    await seedFullUser(DB, "u-boss", "boss", "BossCurrentPw1", "boss");

    const now = Math.floor(Date.now() / 1000);
    const bossToken = await signJwt(
      {
        sub: "u-boss",
        role: "boss",
        name: "Boss",
        login_name: "boss",
        storeId: null,
        entityIds: [],
        iat: now,
        exp: now + 3600
      },
      TEST_JWT_SECRET
    );

    const app = buildAdminResetApp();
    const res = await app.request(
      "/admin/users/u-boss/reset-password",
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${bossToken}`,
          "content-type": "application/json",
          "cf-connecting-ip": "127.0.0.1"
        }
      },
      env,
      mkExecutionCtx()
    );

    expect(res.status).toBe(400);
    const body = (await res.json()) as { ok: boolean; error: string };
    expect(body.error).toBe("CANNOT_RESET_SELF");

    // Boss's own hash is unchanged.
    const row = DB._sqlite
      .prepare("SELECT password_hash FROM sys_users WHERE id='u-boss'")
      .get() as { password_hash: string };
    expect(await verifyPassword("BossCurrentPw1", row.password_hash)).toBe(true);
  });

  it("(h) non-boss (manager) attempting admin reset → 403 ROLE_FORBIDDEN", async () => {
    if (!Database) return;
    const DB = makeDB(Database);
    const CACHE = makeKV();
    const env = mkEnv(DB, CACHE);
    await seedFullUser(DB, "u-mgr", "mgr", "MgrCurrentPw1");
    await seedFullUser(DB, "u-target", "target", "TargetPw1");

    const now = Math.floor(Date.now() / 1000);
    const mgrToken = await signJwt(
      {
        sub: "u-mgr",
        role: "manager",
        name: "Manager",
        login_name: "mgr",
        storeId: "store-1",
        entityIds: ["ent-1"],
        iat: now,
        exp: now + 3600
      },
      TEST_JWT_SECRET
    );

    const app = buildAdminResetApp();
    const res = await app.request(
      "/admin/users/u-target/reset-password",
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${mgrToken}`,
          "content-type": "application/json",
          "cf-connecting-ip": "127.0.0.1"
        }
      },
      env,
      mkExecutionCtx()
    );

    expect(res.status).toBe(403);
    const body = (await res.json()) as { ok: boolean; error: string };
    expect(body.error).toBe("ROLE_FORBIDDEN");

    // Target is untouched.
    const row = DB._sqlite
      .prepare(
        "SELECT password_hash, password_changed_at FROM sys_users WHERE id='u-target'"
      )
      .get() as { password_hash: string; password_changed_at: string | null };
    expect(row.password_changed_at).not.toBeNull();
    expect(await verifyPassword("TargetPw1", row.password_hash)).toBe(true);
  });

  it("(i) temp-session token is rejected by /api/stats with MUST_CHANGE_PASSWORD", async () => {
    if (!Database) return;
    const DB = makeDB(Database);
    const CACHE = makeKV();
    const env = mkEnv(DB, CACHE);

    // Mint a temp-session JWT manually (simulating a fresh first-login).
    const now = Math.floor(Date.now() / 1000);
    const tempToken = await signJwt(
      {
        sub: "u-temp",
        role: "manager",
        name: "Temp User",
        login_name: "temp",
        storeId: "store-1",
        entityIds: [],
        purpose: "password-change",
        iat: now,
        exp: now + 300
      },
      TEST_JWT_SECRET
    );

    const app = buildStatsApp();
    const res = await app.request(
      "/api/stats",
      {
        method: "GET",
        headers: {
          authorization: `Bearer ${tempToken}`
        }
      },
      env,
      mkExecutionCtx()
    );

    expect(res.status).toBe(403);
    const body = (await res.json()) as { ok: boolean; error: string };
    expect(body.error).toBe("MUST_CHANGE_PASSWORD");
  });
});
