/**
 * P5-A2 · `/api/tenant/summary` unit test.
 *
 * Mirrors the stats.test.ts / employees.test.ts pattern: spin up an
 * in-memory better-sqlite3 backed by the production schema, seed a handful
 * of org_stores rows (mix of active / closed / different tenant), then call
 * `computeTenantSummary()` directly. The HTTP wrapper (`handleTenantSummary`)
 * is covered by a separate Hono-level test that also verifies the KV cache
 * HIT/MISS header.
 *
 * Degrades gracefully when better-sqlite3's native binding isn't available
 * (matches the existing convention in the other unit tests).
 */

import { describe, expect, it, beforeAll } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Hono } from "hono";
import type { Env } from "../../src/types";
import {
  computeTenantSummary,
  handleTenantSummary
} from "../../src/routes/tenant-summary";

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

  // Seed FK parents shared by stores.
  sqlite.exec(`
    INSERT OR IGNORE INTO org_entities (id, uen, legal_name, entity_type)
      VALUES ('ent-dh', 'UEN-TEST', 'Dan Hana Group Pte Ltd', 'pte_ltd');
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

describe("P5-A2 · /api/tenant/summary · computeTenantSummary", () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let Database: any;

  beforeAll(async () => {
    try {
      Database = (await import("better-sqlite3")).default;
      const probe = new Database(":memory:");
      probe.close();
    } catch (e) {
      console.warn(
        `[tenant-summary.test] better-sqlite3 unavailable (${(e as Error).message}) — skipping.`
      );
      Database = null;
    }
  });

  it("counts only active stores belonging to the requested tenant", async () => {
    if (!Database) return;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);

    // Seed 11 active stores on the default tenant (mirrors production count),
    // 2 closed stores (must not count), and 1 active store on a different
    // tenant (must not count — scoping check).
    const storeStmt = db._sqlite.prepare(
      `INSERT INTO org_stores
         (id, tenant_id, legacy_id, entity_id, display_name, service_category, status)
       VALUES (?, ?, ?, 'ent-dh', ?, 'hair', ?)`
    );
    for (let i = 1; i <= 11; i++) {
      storeStmt.run(`store-${i}`, "dan_hana_group", `store-${i}`, `Store ${i}`, "active");
    }
    storeStmt.run(
      "store-closed-1",
      "dan_hana_group",
      "store-closed-1",
      "Closed 1",
      "closed"
    );
    storeStmt.run(
      "store-closed-2",
      "dan_hana_group",
      "store-closed-2",
      "Closed 2",
      "closed"
    );
    storeStmt.run(
      "store-other-tenant",
      "other_tenant",
      "store-other-tenant",
      "Other tenant store",
      "active"
    );

    const res = await computeTenantSummary(db as unknown as D1Database);
    expect(res.tenantId).toBe("dan_hana_group");
    expect(res.tenantName).toBe("Dan Hana Group");
    expect(res.storeCount).toBe(11);
    // Wave X2 · stores list — same filter as the count, sorted by name.
    expect(res.stores).toHaveLength(11);
    expect(res.stores[0]?.id).toBeTruthy();
    expect(res.stores[0]?.name).toBeTruthy();
    // Cross-tenant store must not leak into the list.
    expect(res.stores.some((s) => s.id === "store-other-tenant")).toBe(false);
    // Closed stores must not appear in the picker.
    expect(res.stores.some((s) => s.id === "store-closed-1")).toBe(false);
  });

  it("returns zero for an empty tenant", async () => {
    if (!Database) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);
    const res = await computeTenantSummary(db as unknown as D1Database);
    expect(res.storeCount).toBe(0);
    expect(res.tenantName).toBe("Dan Hana Group");
    // Wave X2 · empty tenant → empty stores list, not undefined.
    expect(res.stores).toEqual([]);
  });
});

describe("P5-A2 · /api/tenant/summary · handleTenantSummary (HTTP + cache)", () => {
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

  it("responds 200 with JSON body and sets x-cache MISS on first hit, HIT on second", async () => {
    if (!Database) return;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);
    db._sqlite
      .prepare(
        `INSERT INTO org_stores
           (id, tenant_id, legacy_id, entity_id, display_name, service_category, status)
         VALUES (?, 'dan_hana_group', ?, 'ent-dh', ?, 'hair', 'active')`
      )
      .run("s-1", "s-1", "Store 1");

    const CACHE = makeKV();
    const env = {
      APP_ENV: "test",
      PUBLIC_BASE_URL: "http://localhost",
      TOKENS: {} as never,
      CACHE,
      IMPORTS: {} as never,
      DOCS: {} as never,
      RECEIPTS: {} as never,
      DB: db,
      JWT_SECRET: "tenant-summary-test-secret"
    } as unknown as Env;

    const app = new Hono<{ Bindings: Env }>();
    app.get("/api/tenant/summary", handleTenantSummary);

    const res1 = await app.request(
      "/api/tenant/summary",
      {},
      env,
      mkExecutionCtx()
    );
    expect(res1.status).toBe(200);
    expect(res1.headers.get("x-cache")).toBe("MISS");
    const body1 = (await res1.json()) as {
      tenantId: string;
      tenantName: string;
      storeCount: number;
    };
    expect(body1.storeCount).toBe(1);
    expect(body1.tenantName).toBe("Dan Hana Group");

    // Let waitUntil flush the cache write.
    await new Promise((r) => setTimeout(r, 10));

    const res2 = await app.request(
      "/api/tenant/summary",
      {},
      env,
      mkExecutionCtx()
    );
    expect(res2.status).toBe(200);
    expect(res2.headers.get("x-cache")).toBe("HIT");
    const body2 = await res2.json();
    expect(body2).toEqual(body1);
  });

  it("bypass=1 forces a fresh read and emits x-cache BYPASS", async () => {
    if (!Database) return;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);
    const CACHE = makeKV();
    const env = {
      APP_ENV: "test",
      PUBLIC_BASE_URL: "http://localhost",
      TOKENS: {} as never,
      CACHE,
      IMPORTS: {} as never,
      DOCS: {} as never,
      RECEIPTS: {} as never,
      DB: db,
      JWT_SECRET: "tenant-summary-test-secret"
    } as unknown as Env;

    const app = new Hono<{ Bindings: Env }>();
    app.get("/api/tenant/summary", handleTenantSummary);

    const res = await app.request(
      "/api/tenant/summary?bypass=1",
      {},
      env,
      mkExecutionCtx()
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("x-cache")).toBe("BYPASS");
  });
});
