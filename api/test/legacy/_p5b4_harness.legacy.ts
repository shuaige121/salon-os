/**
 * P5-B4 Self-QA harness (full HTTP round-trip).
 *
 * This is NOT a replacement for users.test.ts — it's a full HTTP-level
 * proof that the Hono app, middleware, and audit writer all play together
 * through the wire format the web client consumes. Covers:
 *   1. Boss JWT → create → 201 + initial_password
 *   2. List sees new row
 *   3. Detail fetch
 *   4. Role change emits user.role_changed + user.updated audit rows
 *   5. Deactivate is soft: sys_users row count preserved + status='inactive'
 *   6. Reactivate flips status back
 *   7. Self-deactivate guard rejects
 *
 * Filename prefixed with underscore so it runs after the lexicographically-
 * earlier users.test.ts and doesn't confuse anyone scanning the test list.
 */

import { describe, expect, it, beforeAll } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Hono } from "hono";
import {
  handleListUsers,
  handleGetUser,
  handleCreateUser,
  handleUpdateUser,
  handleDeactivateUser,
  handleReactivateUser
} from "../../src/routes/users";
import { requirePermission, type RbacVariables } from "../../src/middleware/rbac";
import { signJwt } from "../../src/auth/jwt";
import type { Env } from "../../src/types";

const TEST_SECRET = "p5b4-harness-secret";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function makeDB(Database: any) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sqlite = new Database(":memory:") as any;
  const schema = readFileSync(
    resolve(__dirname, "../../db/schema.sql"),
    "utf8"
  );
  sqlite.exec(schema);
  sqlite.pragma("foreign_keys = ON");
  sqlite.exec(`
    INSERT OR IGNORE INTO org_entities (id, uen, legal_name, entity_type)
      VALUES ('ent-dh', 'UEN-TEST', 'Dan Hana Group Pte Ltd', 'pte_ltd');
    INSERT OR IGNORE INTO org_stores (id, legacy_id, entity_id, display_name, service_category)
      VALUES ('store-1', 'store-1', 'ent-dh', 'Store 1', 'hair');
  `);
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
let Database: any;

beforeAll(async () => {
  try {
    Database = (await import("better-sqlite3")).default;
    const probe = new Database(":memory:");
    probe.close();
  } catch (e) {
    console.warn(
      `[_p5b4_harness.test] better-sqlite3 unavailable (${(e as Error).message}) — skipping`
    );
    Database = null;
  }
});

describe("P5-B4 · full HTTP harness · CRUD + audit + soft-delete", () => {
  it("boss CRUD round-trip + soft-delete preserves sys_users row + audit rows", async () => {
    if (!Database) return;
    const DB = makeDB(Database);
    const env = {
      APP_ENV: "test",
      PUBLIC_BASE_URL: "http://localhost",
      TOKENS: makeKV(),
      CACHE: makeKV(),
      IMPORTS: {} as never,
      DOCS: {} as never,
      RECEIPTS: {} as never,
      DB,
      JWT_SECRET: TEST_SECRET
    } as unknown as Env;

    const now = Math.floor(Date.now() / 1000);
    const token = await signJwt(
      {
        sub: "boss_harness",
        role: "boss",
        name: "Harness Boss",
        login_name: "harness-boss",
        storeId: null,
        entityIds: [],
        iat: now,
        exp: now + 3600
      },
      TEST_SECRET
    );

    const app = new Hono<{ Bindings: Env; Variables: RbacVariables }>();
    app.get("/api/users", requirePermission("users:admin"), handleListUsers);
    app.get("/api/users/:id", requirePermission("users:admin"), handleGetUser);
    app.post("/api/users", requirePermission("users:admin"), handleCreateUser);
    app.patch(
      "/api/users/:id",
      requirePermission("users:admin"),
      handleUpdateUser
    );
    app.post(
      "/api/users/:id/deactivate",
      requirePermission("users:admin"),
      handleDeactivateUser
    );
    app.post(
      "/api/users/:id/reactivate",
      requirePermission("users:admin"),
      handleReactivateUser
    );

    const headers = {
      authorization: `Bearer ${token}`,
      "content-type": "application/json"
    };
    const exec = mkExecutionCtx();

    // 1. CREATE
    const createRes = await app.request(
      "/api/users",
      {
        method: "POST",
        headers,
        body: JSON.stringify({
          login_name: "harness_u1",
          role: "manager",
          scope_store_id: "store-1",
          phone_e164: "+6591000001"
        })
      },
      env,
      exec
    );
    expect(createRes.status).toBe(201);
    const createBody = (await createRes.json()) as {
      ok: boolean;
      user: { id: string; kind: string };
      initial_password: string;
    };
    expect(createBody.ok).toBe(true);
    expect(createBody.initial_password).toBe("000000");
    expect(createBody.user.kind).toBe("manager");
    const userId = createBody.user.id;

    // 2. LIST sees the new row
    const listRes = await app.request("/api/users", { headers }, env, exec);
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as {
      total: number;
      items: { id: string }[];
    };
    expect(listBody.total).toBe(1);
    expect(listBody.items.map((i) => i.id)).toContain(userId);

    // 3. GET single
    const getRes = await app.request(
      `/api/users/${userId}`,
      { headers },
      env,
      exec
    );
    expect(getRes.status).toBe(200);
    const getBody = (await getRes.json()) as { user: { kind: string } };
    expect(getBody.user.kind).toBe("manager");

    // 4. PATCH — promote to finance
    const patchRes = await app.request(
      `/api/users/${userId}`,
      {
        method: "PATCH",
        headers,
        body: JSON.stringify({ role: "finance", scope_store_id: null })
      },
      env,
      exec
    );
    expect(patchRes.status).toBe(200);
    const patchBody = (await patchRes.json()) as { user: { kind: string } };
    expect(patchBody.user.kind).toBe("finance");

    // 5. DEACTIVATE — row count must not change
    const beforeCount = (DB._sqlite
      .prepare("SELECT count(*) AS n FROM sys_users")
      .get() as { n: number }).n;
    const deactRes = await app.request(
      `/api/users/${userId}/deactivate`,
      { method: "POST", headers },
      env,
      exec
    );
    expect(deactRes.status).toBe(200);
    const deactBody = (await deactRes.json()) as {
      user: { active: boolean; status: string };
    };
    expect(deactBody.user.active).toBe(false);
    expect(deactBody.user.status).toBe("inactive");
    const afterCount = (DB._sqlite
      .prepare("SELECT count(*) AS n FROM sys_users")
      .get() as { n: number }).n;
    expect(afterCount).toBe(beforeCount); // NEVER hard-deleted

    // 6. REACTIVATE
    const reactRes = await app.request(
      `/api/users/${userId}/reactivate`,
      { method: "POST", headers },
      env,
      exec
    );
    expect(reactRes.status).toBe(200);
    const reactBody = (await reactRes.json()) as {
      user: { active: boolean };
    };
    expect(reactBody.user.active).toBe(true);

    // 7. Self-deactivate guard
    const selfRes = await app.request(
      `/api/users/boss_harness/deactivate`,
      { method: "POST", headers },
      env,
      exec
    );
    expect(selfRes.status).toBe(400);
    const selfBody = (await selfRes.json()) as { error: string };
    expect(selfBody.error).toBe("CANNOT_DEACTIVATE_SELF");

    // Drain any pending waitUntil writes so the audit-log assertions hit.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const pending = (exec as any)?._pending as Promise<unknown>[] | undefined;
    if (pending) await Promise.allSettled(pending);
    // Also yield for any microtasks.
    await new Promise((r) => setTimeout(r, 50));

    // Count audit rows per action.
    const auditRows = DB._sqlite
      .prepare(`SELECT action, count(*) AS n FROM sys_audit_log GROUP BY action`)
      .all() as { action: string; n: number }[];
    const auditMap: Record<string, number> = {};
    for (const r of auditRows) auditMap[r.action] = r.n;

    // Explicit assertions per P5-B4 contract audit actions.
    expect(auditMap["user.created"]).toBe(1);
    expect(auditMap["user.updated"]).toBeGreaterThanOrEqual(1);
    expect(auditMap["user.role_changed"]).toBe(1);
    expect(auditMap["user.deactivated"]).toBe(1);
    expect(auditMap["user.reactivated"]).toBe(1);
  });
});
