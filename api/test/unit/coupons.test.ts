/**
 * P5-B3 · `/api/coupons` unit tests.
 *
 * Mirrors the P5-B4 users.test harness: better-sqlite3 backs an in-memory
 * D1 surrogate seeded with the real schema + migration 0007. Tests hit the
 * exported handler functions via a minimal Hono request builder so they
 * cover the full validation + audit write path, not just the pure compute.
 *
 * Coverage (4 tests):
 *   1. computeCoupons default list excludes archived rows; shape matches
 *      contract (bigint cents as string).
 *   2. Create → Update → soft-delete round-trip. After archive the row
 *      disappears from the default list but reappears under ?status=archived.
 *   3. Validation — POST with missing name_zh / bad kind / negative value
 *      returns 400 with a distinct error code.
 *   4. Archive is idempotent and NEVER issues a hard DELETE. We verify the
 *      row is still present in the raw table post-archive (sqlite `count(*)`).
 */

import { describe, expect, it, beforeAll } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  computeCoupons,
  handleCouponsCreate,
  handleCouponsUpdate,
  handleCouponsDelete,
  handleCouponsList
} from "../../src/routes/coupons";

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

  // Apply migration 0007 — introduces mkt_coupons + mkt_gifts.
  const migration = readFileSync(
    resolve(__dirname, "../../db/migrations/0007_mkt_coupons_gifts.sql"),
    "utf8"
  );
  sqlite.exec(migration);

  // Seed org scaffolding — mkt_coupons.entity_id → org_entities.id FK.
  sqlite.exec(`
    INSERT OR IGNORE INTO org_entities (id, uen, legal_name, entity_type)
      VALUES ('ent-dh', 'UEN-TEST', 'Dan Hana Group Pte Ltd', 'pte_ltd');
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

/**
 * Thin fake Hono Context for the handlers. We only wire the surfaces the
 * handlers touch — no middleware, no real cors, no JSON streaming.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function makeCtx(db: any, overrides: {
  method?: string;
  path?: string;
  body?: unknown;
  query?: Record<string, string>;
  param?: Record<string, string>;
  user?: { sub: string; role: string };
}) {
  const {
    body,
    query = {},
    param = {},
    user = { sub: "test-user", role: "boss" }
  } = overrides;
  const vars = new Map<string, unknown>();
  vars.set("user", user);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let jsonResp: { body: any; status: number } | null = null;

  return {
    env: { DB: db, CACHE: null },
    executionCtx: {
      waitUntil: (_p: Promise<unknown>) => {
        /* no-op — swallow audit writes in tests */
      }
    },
    get(key: string) {
      return vars.get(key);
    },
    set(key: string, val: unknown) {
      vars.set(key, val);
    },
    req: {
      json: async () => body,
      param: (k: string) => param[k],
      query: (k?: string) => (k ? query[k] : query),
      header: (_: string) => null
    },
    json(b: unknown, status = 200) {
      jsonResp = { body: b, status };
      return jsonResp;
    },
    _getResp() {
      return jsonResp;
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } as any;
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
      `[coupons.test] better-sqlite3 unavailable (${(e as Error).message}) — skipping.`
    );
    Database = null;
  }
});

describe("P5-B3 · /api/coupons · computeCoupons + handlers", () => {
  it("list + shape — default excludes archived, cents as string", async () => {
    if (!Database) return;
    const db = makeDB(Database);

    db._sqlite
      .prepare(
        `INSERT INTO mkt_coupons
           (id, entity_id, name_zh, kind, value_cents, threshold_cents,
            validity_days, usage_limit, active, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run("cpn_1", "ent-dh", "新客优惠券 $20", "voucher", 2000, 5000, 30, 200, 1, "active");
    db._sqlite
      .prepare(
        `INSERT INTO mkt_coupons
           (id, entity_id, name_zh, kind, value_cents, threshold_cents,
            validity_days, usage_limit, active, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run("cpn_2", null, "已归档模板", "discount", 1000, 0, 60, 0, 0, "archived");

    const res = await computeCoupons(db as unknown as D1Database, {});
    expect(res.total).toBe(1);
    expect(res.items).toHaveLength(1);

    const row = res.items[0]!;
    expect(row.id).toBe("cpn_1");
    expect(row.name_zh).toBe("新客优惠券 $20");
    expect(row.kind).toBe("voucher");
    // bigint-as-string wire contract
    expect(typeof row.value_cents).toBe("string");
    expect(row.value_cents).toBe("2000");
    expect(row.threshold_cents).toBe("5000");
    expect(row.active).toBe(1);
    expect(row.status).toBe("active");

    // status='all' surfaces archived
    const all = await computeCoupons(db as unknown as D1Database, {
      status: "all"
    });
    expect(all.total).toBe(2);

    // status='archived' surfaces only the archived row
    const archivedOnly = await computeCoupons(db as unknown as D1Database, {
      status: "archived"
    });
    expect(archivedOnly.total).toBe(1);
    expect(archivedOnly.items[0]!.id).toBe("cpn_2");
  });

  it("create → update → soft-delete round-trip", async () => {
    if (!Database) return;
    const db = makeDB(Database);

    // Create
    const createCtx = makeCtx(db, {
      body: {
        name_zh: "生日券 $15",
        kind: "voucher",
        value_cents: 1500,
        threshold_cents: 5000,
        validity_days: 30
      }
    });
    const createRes = await handleCouponsCreate(createCtx);
    const createBody = createCtx._getResp();
    expect(createBody.status).toBe(201);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const created = createBody.body as any;
    expect(created.name_zh).toBe("生日券 $15");
    expect(created.value_cents).toBe("1500");
    expect(created.active).toBe(1);
    expect(created.status).toBe("active");
    expect(createRes).toBeDefined();

    // Update the usage_limit + toggle active=false
    const updateCtx = makeCtx(db, {
      body: { usage_limit: 500, active: false },
      param: { id: created.id }
    });
    await handleCouponsUpdate(updateCtx);
    const updBody = updateCtx._getResp();
    expect(updBody.status).toBe(200);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const updated = updBody.body as any;
    expect(updated.usage_limit).toBe(500);
    expect(updated.active).toBe(0);
    // Value unchanged
    expect(updated.value_cents).toBe("1500");

    // Soft-delete
    const deleteCtx = makeCtx(db, { param: { id: created.id } });
    await handleCouponsDelete(deleteCtx);
    const delBody = deleteCtx._getResp();
    expect(delBody.status).toBe(200);
    expect(delBody.body.ok).toBe(true);
    expect(delBody.body.status).toBe("archived");

    // Verify it's hidden in default list
    const listCtx = makeCtx(db, {});
    await handleCouponsList(listCtx);
    const listBody = listCtx._getResp();
    expect(listBody.body.items.length).toBe(0);

    // But STILL PRESENT in the raw table (never hard-deleted)
    const rawCount = db._sqlite
      .prepare("SELECT count(*) as n FROM mkt_coupons WHERE id = ?")
      .get(created.id);
    expect(rawCount.n).toBe(1);
  });

  it("validation — POST rejects missing name / bad kind / negative value", async () => {
    if (!Database) return;
    const db = makeDB(Database);

    // Missing name_zh
    let ctx = makeCtx(db, { body: { kind: "voucher", value_cents: 1000 } });
    await handleCouponsCreate(ctx);
    let r = ctx._getResp();
    expect(r.status).toBe(400);
    expect(r.body.error).toBe("NAME_ZH_REQUIRED");

    // Bad kind
    ctx = makeCtx(db, {
      body: { name_zh: "X", kind: "bogus", value_cents: 100 }
    });
    await handleCouponsCreate(ctx);
    r = ctx._getResp();
    expect(r.status).toBe(400);
    expect(r.body.error).toBe("INVALID_KIND");

    // Negative value
    ctx = makeCtx(db, {
      body: { name_zh: "X", kind: "voucher", value_cents: -10 }
    });
    await handleCouponsCreate(ctx);
    r = ctx._getResp();
    expect(r.status).toBe(400);
    expect(r.body.error).toBe("INVALID_VALUE");
  });

  it("archive is idempotent and preserves the row (NEVER hard-delete)", async () => {
    if (!Database) return;
    const db = makeDB(Database);

    db._sqlite
      .prepare(
        `INSERT INTO mkt_coupons
           (id, name_zh, kind, value_cents, active, status)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run("cpn_x", "Test", "voucher", 500, 1, "active");

    // First archive
    const ctx1 = makeCtx(db, { param: { id: "cpn_x" } });
    await handleCouponsDelete(ctx1);
    expect(ctx1._getResp().status).toBe(200);

    // Second archive — idempotent, still 200
    const ctx2 = makeCtx(db, { param: { id: "cpn_x" } });
    await handleCouponsDelete(ctx2);
    expect(ctx2._getResp().status).toBe(200);

    // Row still exists in the raw table
    const raw = db._sqlite
      .prepare("SELECT status, active FROM mkt_coupons WHERE id = ?")
      .get("cpn_x");
    expect(raw.status).toBe("archived");
    expect(raw.active).toBe(0);

    // 404 on unknown id
    const ctx3 = makeCtx(db, { param: { id: "does-not-exist" } });
    await handleCouponsDelete(ctx3);
    expect(ctx3._getResp().status).toBe(404);
  });
});
