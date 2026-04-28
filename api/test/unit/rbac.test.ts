/**
 * C8-B · RBAC middleware unit tests.
 *
 * Coverage:
 *   - Role MATCH → next() runs (200)
 *   - Role MISS  → 403 with code `ROLE_FORBIDDEN`
 *   - Scope MISMATCH (store) → 403 with code `SCOPE_MISMATCH`
 *   - No identity at all → 401 `UNAUTHORIZED`
 *   - Boss bypasses scope checks (positive)
 *   - Bearer-JWT auth path
 *   - Spoofed x-user-* headers are ignored on the public API
 *   - Pure `hasPermission()` unit coverage across 5 roles × 4 keys × 3 scopes
 *
 * We mount the middleware on a tiny Hono app instead of importing the real
 * `api/src/index.ts`, which pulls in Worker Env bindings (D1/KV/R2) that
 * aren't wired in the Node test harness.
 */
import { describe, expect, it } from "vitest";
import { Hono } from "hono";
import type { Env } from "../../src/types";
import {
  requirePermission,
  requireAuth,
  type RbacVariables
} from "../../src/middleware/rbac";
import {
  hasPermission,
  PERMISSIONS,
  roleCan,
  type PermissionKey
} from "../../src/lib/permissions";
import { signJwt, type JwtPayload } from "../../src/auth/jwt";

// ── Helpers ────────────────────────────────────────────────────────────────

type AppEnv = { Bindings: Env; Variables: RbacVariables };

function mkApp() {
  const app = new Hono<AppEnv>();
  // Simulate protected routes for assertions
  app.get(
    "/members",
    requirePermission("members:read"),
    (c) => c.json({ ok: true, caller: c.get("user").sub })
  );
  app.post(
    "/employees",
    requirePermission("employees:write"),
    (c) => c.json({ ok: true })
  );
  // Wave 2.2.3 D4-mgr-fix: /reports/revenue now scope=own_store with manager.
  app.get(
    "/reports/revenue",
    requirePermission("reports:read"),
    (c) => c.json({ ok: true, caller: c.get("user").sub, role: c.get("user").role })
  );
  app.get(
    "/authed",
    requireAuth(),
    (c) => c.json({ ok: true, caller: c.get("user").sub })
  );
  return app;
}

type Identity = {
  sub?: string;
  role?: string;
  storeId?: string | null;
  entityIds?: string[];
};

const TEST_JWT_SECRET = "unit-test-secret-dont-use-in-prod";

/** Minimal Env stub. Only JWT_SECRET is read by the rbac middleware. */
const TEST_ENV = {
  APP_ENV: "test",
  PUBLIC_BASE_URL: "http://localhost",
  TOKENS: {} as KVNamespace,
  CACHE: {} as KVNamespace,
  IMPORTS: {} as R2Bucket,
  DOCS: {} as R2Bucket,
  RECEIPTS: {} as R2Bucket,
  DB: {} as D1Database,
  JWT_SECRET: TEST_JWT_SECRET
} as const satisfies Env;

async function headersFor(id: Identity): Promise<Record<string, string>> {
  const now = Math.floor(Date.now() / 1000);
  const payload: JwtPayload = {
    sub: id.sub ?? "u-test",
    role: id.role ?? "staff",
    name: "Test User",
    login_name: id.sub ?? "u-test",
    storeId: id.storeId ?? null,
    entityIds: id.entityIds ?? [],
    iat: now,
    exp: now + 3600
  };
  return { authorization: `Bearer ${await signJwt(payload, TEST_JWT_SECRET)}` };
}

// ── Pure hasPermission() matrix ────────────────────────────────────────────

describe("hasPermission — role + scope matrix", () => {
  const roles = ["boss", "finance", "manager", "staff", "customer"] as const;
  const keys: PermissionKey[] = [
    "members:read",
    "employees:write",
    "admin:ingest",
    "reports:read"
  ];

  it("boss is allowed for every key, any scope", () => {
    for (const key of keys) {
      const v = hasPermission(
        { role: "boss", storeId: null, entityIds: [] },
        key,
        { storeId: "ANY" }
      );
      expect(v.ok).toBe(true);
    }
  });

  it("customer is denied everywhere (no customer-facing perms in current map)", () => {
    for (const key of keys) {
      const v = hasPermission(
        { role: "customer", storeId: null, entityIds: [] },
        key
      );
      expect(v.ok).toBe(false);
      if (!v.ok) expect(v.code).toBe("ROLE_FORBIDDEN");
    }
  });

  it("staff@store-A is allowed to read members in store-A but not store-B", () => {
    const same = hasPermission(
      { role: "staff", storeId: "store-A", entityIds: [] },
      "members:read",
      { storeId: "store-A" }
    );
    const other = hasPermission(
      { role: "staff", storeId: "store-A", entityIds: [] },
      "members:read",
      { storeId: "store-B" }
    );
    expect(same.ok).toBe(true);
    expect(other.ok).toBe(false);
    if (!other.ok) expect(other.code).toBe("SCOPE_MISMATCH");
  });

  it("manager cannot write employees (boss/finance only)", () => {
    const v = hasPermission(
      { role: "manager", storeId: "store-A", entityIds: ["ent-1"] },
      "employees:write"
    );
    expect(v.ok).toBe(false);
    if (!v.ok) expect(v.code).toBe("ROLE_FORBIDDEN");
  });

  it("finance reads reports with no ctx.storeId (own_store with undefined target → allow)", () => {
    // Wave 2.2.3 D4-mgr-fix: reports:read is now scope=own_store. Finance
    // without ?storeId= passes because hasPermission falls through to
    // "ROLE_OK-but-SCOPE_UNKNOWN → ok:true" when ctx.storeId is empty.
    const v = hasPermission(
      { role: "finance", storeId: null, entityIds: ["e1", "e2"] },
      "reports:read"
    );
    expect(v.ok).toBe(true);
  });

  it("manager@store-A reads reports for store-A (own_store match)", () => {
    // Wave 2.2.3 D4-mgr-fix: manager now allowed on reports:read, scoped to
    // own store. Matching storeId → ok.
    const ok = hasPermission(
      { role: "manager", storeId: "store-A", entityIds: [] },
      "reports:read",
      { storeId: "store-A" }
    );
    expect(ok.ok).toBe(true);
  });

  it("manager@store-A is blocked from reports for store-B (SCOPE_MISMATCH)", () => {
    // Wave 2.2.3 D4-mgr-fix: manager requesting another store → SCOPE_MISMATCH.
    const mismatch = hasPermission(
      { role: "manager", storeId: "store-A", entityIds: [] },
      "reports:read",
      { storeId: "store-B" }
    );
    expect(mismatch.ok).toBe(false);
    if (!mismatch.ok) expect(mismatch.code).toBe("SCOPE_MISMATCH");
  });

  it("manager reads reports without ?storeId= (middleware defers fallback to handler)", () => {
    // Manager with no explicit ctx.storeId → hasPermission returns ok
    // (ROLE_OK-but-SCOPE_UNKNOWN). The handler then fills effectiveStoreId
    // from user.storeId before hitting SQL.
    const v = hasPermission(
      { role: "manager", storeId: "store-A", entityIds: [] },
      "reports:read"
    );
    expect(v.ok).toBe(true);
  });

  it("staff cannot read reports (not in reports:read role list)", () => {
    // reports:read = [boss, finance, manager] post-fix. Staff still 403.
    const v = hasPermission(
      { role: "staff", storeId: "store-A", entityIds: [] },
      "reports:read",
      { storeId: "store-A" }
    );
    expect(v.ok).toBe(false);
    if (!v.ok) expect(v.code).toBe("ROLE_FORBIDDEN");
  });

  it("roleCan is the scope-agnostic twin of hasPermission", () => {
    for (const role of roles) {
      for (const key of keys) {
        const entry = PERMISSIONS[key];
        // Safe: keys is an array of literal PermissionKey members, entry
        // is guaranteed defined at runtime.
        expect(roleCan(role, key)).toBe(
          (entry!.roles as readonly string[]).includes(role)
        );
      }
    }
  });
});

// ── Middleware at the HTTP boundary ────────────────────────────────────────

describe("requirePermission — HTTP boundary", () => {
  it("200 when role matches and scope matches", async () => {
    const app = mkApp();
    const res = await app.request(
      "/members?storeId=store-A",
      { headers: await headersFor({ sub: "u1", role: "staff", storeId: "store-A" }) },
      TEST_ENV
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; caller: string };
    expect(body.ok).toBe(true);
    expect(body.caller).toBe("u1");
  });

  it("403 ROLE_FORBIDDEN when role lacks permission", async () => {
    const app = mkApp();
    const res = await app.request(
      "/employees",
      {
        method: "POST",
        headers: await headersFor({ sub: "u1", role: "manager", storeId: "store-A" })
      },
      TEST_ENV
    );
    expect(res.status).toBe(403);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe("ROLE_FORBIDDEN");
  });

  it("403 SCOPE_MISMATCH when staff hits other store", async () => {
    const app = mkApp();
    const res = await app.request(
      "/members?storeId=store-B",
      { headers: await headersFor({ sub: "u1", role: "staff", storeId: "store-A" }) },
      TEST_ENV
    );
    expect(res.status).toBe(403);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe("SCOPE_MISMATCH");
  });

  it("401 UNAUTHORIZED when no headers and no bearer", async () => {
    const app = mkApp();
    const res = await app.request("/members", {}, TEST_ENV);
    expect(res.status).toBe(401);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe("UNAUTHORIZED");
  });

  it("200 when boss queries other store (scope bypass)", async () => {
    const app = mkApp();
    const res = await app.request(
      "/members?storeId=store-Z",
      { headers: await headersFor({ sub: "boss-1", role: "boss", storeId: null }) },
      TEST_ENV
    );
    expect(res.status).toBe(200);
  });

  it("ignores spoofed x-user headers when no signed session is present", async () => {
    const app = mkApp();
    const res = await app.request(
      "/members?storeId=store-Z",
      {
        headers: {
          "x-user-id": "boss-1",
          "x-user-role": "boss",
          "x-user-store-id": "store-Z"
        }
      },
      TEST_ENV
    );
    expect(res.status).toBe(401);
  });

  it("accepts Bearer JWT when x-user-* headers are absent", async () => {
    const app = mkApp();
    const now = Math.floor(Date.now() / 1000);
    const payload: JwtPayload = {
      sub: "u-bearer",
      role: "staff",
      name: "Test",
      login_name: "test",
      storeId: "store-A",
      entityIds: [],
      iat: now,
      exp: now + 3600
    };
    const token = await signJwt(payload, TEST_JWT_SECRET);
    const res = await app.request(
      "/members?storeId=store-A",
      { headers: { authorization: `Bearer ${token}` } },
      TEST_ENV
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; caller: string };
    expect(body.caller).toBe("u-bearer");
  });

  // ── Bug 20260424 · cookie-path resolver ────────────────────────────────────
  //
  // Browsers calling api.salonosg.com directly from salonosg.com carry the
  // HttpOnly `salon_os_session` cookie (Domain=.salonosg.com shared across
  // apex + subdomain) but NOT an Authorization: Bearer header, and they are
  // NOT proxied through Next.js middleware that would inject `x-user-*`
  // forwarded headers. Prior to this fix every authenticated cross-origin API
  // request returned 401 UNAUTHORIZED — the dashboard rendered "无法加载数据
  // UNAUTHORIZED" for seconds after login. Cookie-path in resolveUser()
  // closes the loop.
  it("accepts salon_os_session cookie when headers + Bearer are absent", async () => {
    const app = mkApp();
    const now = Math.floor(Date.now() / 1000);
    const payload: JwtPayload = {
      sub: "u-cookie",
      role: "boss",
      name: "Boss",
      login_name: "boss",
      storeId: null,
      entityIds: [],
      iat: now,
      exp: now + 3600
    };
    const token = await signJwt(payload, TEST_JWT_SECRET);
    const res = await app.request(
      "/members?storeId=store-A",
      {
        headers: {
          cookie: `salon_os_session=${token}; other=foo`
        }
      },
      TEST_ENV
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; caller: string };
    expect(body.caller).toBe("u-cookie");
  });

  it("401 when cookie present but signature invalid", async () => {
    const app = mkApp();
    // Forge a token signed with a DIFFERENT secret — verify must reject it.
    const now = Math.floor(Date.now() / 1000);
    const payload: JwtPayload = {
      sub: "u-forged",
      role: "boss",
      name: "Forged",
      login_name: "x",
      storeId: null,
      entityIds: [],
      iat: now,
      exp: now + 3600
    };
    const badToken = await signJwt(payload, "wrong-secret-0123456789abcdef");
    const res = await app.request(
      "/members?storeId=store-A",
      { headers: { cookie: `salon_os_session=${badToken}` } },
      TEST_ENV
    );
    expect(res.status).toBe(401);
  });

  it("cookie-path honours requireAuth() gate as well", async () => {
    const app = mkApp();
    const now = Math.floor(Date.now() / 1000);
    const payload: JwtPayload = {
      sub: "u-cookie-auth",
      role: "staff",
      name: "Staff",
      login_name: "s",
      storeId: "store-B",
      entityIds: [],
      iat: now,
      exp: now + 3600
    };
    const token = await signJwt(payload, TEST_JWT_SECRET);
    const res = await app.request(
      "/authed",
      {
        headers: {
          // Emulate a realistic browser Cookie header with multiple entries.
          cookie: `foo=bar; salon_os_session=${token}; NEXT_LOCALE=zh-CN`
        }
      },
      TEST_ENV
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; caller: string };
    expect(body.caller).toBe("u-cookie-auth");
  });

  it("requireAuth() passes any authenticated user", async () => {
    const app = mkApp();
    const res = await app.request(
      "/authed",
      { headers: await headersFor({ sub: "u1", role: "customer" }) },
      TEST_ENV
    );
    expect(res.status).toBe(200);
  });

  it("requireAuth() still 401s without identity", async () => {
    const app = mkApp();
    const res = await app.request("/authed", {}, TEST_ENV);
    expect(res.status).toBe(401);
  });

  it("requirePermission throws at mount time for unknown key", () => {
    expect(() =>
      // Cast because the unknown key isn't in the union — runtime check still fires.
      requirePermission("not-a-real-key" as PermissionKey)
    ).toThrow(/unknown permission key/);
  });

  // ── Wave 2.2.3 D4-mgr-fix · reports:read HTTP boundary ─────────────────────
  it("200 when manager requests reports for their own store", async () => {
    const app = mkApp();
    const res = await app.request(
      "/reports/revenue?storeId=store-A",
      { headers: await headersFor({ sub: "mgr-1", role: "manager", storeId: "store-A" }) },
      TEST_ENV
    );
    expect(res.status).toBe(200);
  });

  it("403 SCOPE_MISMATCH when manager hits a different store's reports", async () => {
    const app = mkApp();
    const res = await app.request(
      "/reports/revenue?storeId=store-B",
      { headers: await headersFor({ sub: "mgr-1", role: "manager", storeId: "store-A" }) },
      TEST_ENV
    );
    expect(res.status).toBe(403);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe("SCOPE_MISMATCH");
  });

  it("200 when manager requests reports without ?storeId= (handler fallback path)", async () => {
    const app = mkApp();
    const res = await app.request(
      "/reports/revenue",
      { headers: await headersFor({ sub: "mgr-1", role: "manager", storeId: "store-A" }) },
      TEST_ENV
    );
    expect(res.status).toBe(200);
  });

  it("403 ROLE_FORBIDDEN when staff hits reports (not in reports:read roles)", async () => {
    const app = mkApp();
    const res = await app.request(
      "/reports/revenue?storeId=store-A",
      { headers: await headersFor({ sub: "s-1", role: "staff", storeId: "store-A" }) },
      TEST_ENV
    );
    expect(res.status).toBe(403);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe("ROLE_FORBIDDEN");
  });
});
