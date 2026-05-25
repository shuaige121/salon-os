/**
 * P5-B3 · `/api/gifts` unit tests.
 *
 * Mirrors coupons.test structure. See that file for harness rationale.
 *
 * Coverage (4 tests):
 *   1. computeGifts default list excludes archived; shape with bigint-as-string.
 *   2. Create → Update → soft-delete round-trip.
 *   3. Validation — POST rejects missing name / non-positive face_value.
 *   4. Archive idempotent + row preservation (NEVER hard-delete).
 */

import { describe, expect, it, beforeAll } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  computeGifts,
  handleGiftsCreate,
  handleGiftsUpdate,
  handleGiftsDelete,
  handleGiftsList
} from "../../src/routes/gifts";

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

  const migration = readFileSync(
    resolve(__dirname, "../../db/migrations/0007_mkt_coupons_gifts.sql"),
    "utf8"
  );
  sqlite.exec(migration);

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

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function makeCtx(db: any, overrides: {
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
        /* no-op */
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
      `[gifts.test] better-sqlite3 unavailable (${(e as Error).message}) — skipping.`
    );
    Database = null;
  }
});

describe("P5-B3 · /api/gifts · computeGifts + handlers", () => {
  it("list + shape — default excludes archived, face_value_cents as string", async () => {
    if (!Database) return;
    const db = makeDB(Database);

    db._sqlite
      .prepare(
        `INSERT INTO mkt_gifts
           (id, entity_id, name_zh, face_value_cents, validity_days,
            usage_limit, active, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run("gft_1", "ent-dh", "护发礼品卡 $50", 5000, 180, 100, 1, "active");
    db._sqlite
      .prepare(
        `INSERT INTO mkt_gifts
           (id, name_zh, face_value_cents, active, status)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run("gft_2", "已归档礼品", 10000, 0, "archived");

    const res = await computeGifts(db as unknown as D1Database, {});
    expect(res.total).toBe(1);
    expect(res.items).toHaveLength(1);

    const row = res.items[0]!;
    expect(row.id).toBe("gft_1");
    expect(row.name_zh).toBe("护发礼品卡 $50");
    expect(typeof row.face_value_cents).toBe("string");
    expect(row.face_value_cents).toBe("5000");
    expect(row.active).toBe(1);
    expect(row.status).toBe("active");

    const all = await computeGifts(db as unknown as D1Database, {
      status: "all"
    });
    expect(all.total).toBe(2);

    const archivedOnly = await computeGifts(db as unknown as D1Database, {
      status: "archived"
    });
    expect(archivedOnly.total).toBe(1);
    expect(archivedOnly.items[0]!.id).toBe("gft_2");
  });

  it("create → update → soft-delete round-trip", async () => {
    if (!Database) return;
    const db = makeDB(Database);

    const createCtx = makeCtx(db, {
      body: {
        name_zh: "周年礼品卡 $100",
        face_value_cents: 10000,
        validity_days: 365
      }
    });
    await handleGiftsCreate(createCtx);
    const createBody = createCtx._getResp();
    expect(createBody.status).toBe(201);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const created = createBody.body as any;
    expect(created.name_zh).toBe("周年礼品卡 $100");
    expect(created.face_value_cents).toBe("10000");
    expect(created.validity_days).toBe(365);
    expect(created.active).toBe(1);

    // Update validity_days + face_value
    const updateCtx = makeCtx(db, {
      body: { face_value_cents: 12000, validity_days: 180, active: false },
      param: { id: created.id }
    });
    await handleGiftsUpdate(updateCtx);
    const updBody = updateCtx._getResp();
    expect(updBody.status).toBe(200);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const updated = updBody.body as any;
    expect(updated.face_value_cents).toBe("12000");
    expect(updated.validity_days).toBe(180);
    expect(updated.active).toBe(0);

    // Soft-delete
    const deleteCtx = makeCtx(db, { param: { id: created.id } });
    await handleGiftsDelete(deleteCtx);
    expect(deleteCtx._getResp().status).toBe(200);
    expect(deleteCtx._getResp().body.status).toBe("archived");

    // Default list hides it
    const listCtx = makeCtx(db, {});
    await handleGiftsList(listCtx);
    expect(listCtx._getResp().body.items.length).toBe(0);

    // Raw table still has row
    const rawCount = db._sqlite
      .prepare("SELECT count(*) as n FROM mkt_gifts WHERE id = ?")
      .get(created.id);
    expect(rawCount.n).toBe(1);
  });

  it("validation — POST rejects missing name / zero face_value", async () => {
    if (!Database) return;
    const db = makeDB(Database);

    let ctx = makeCtx(db, { body: { face_value_cents: 5000 } });
    await handleGiftsCreate(ctx);
    let r = ctx._getResp();
    expect(r.status).toBe(400);
    expect(r.body.error).toBe("NAME_ZH_REQUIRED");

    ctx = makeCtx(db, { body: { name_zh: "X", face_value_cents: 0 } });
    await handleGiftsCreate(ctx);
    r = ctx._getResp();
    expect(r.status).toBe(400);
    expect(r.body.error).toBe("INVALID_FACE_VALUE");

    ctx = makeCtx(db, { body: { name_zh: "X", face_value_cents: -100 } });
    await handleGiftsCreate(ctx);
    r = ctx._getResp();
    expect(r.status).toBe(400);
    expect(r.body.error).toBe("INVALID_FACE_VALUE");
  });

  it("archive idempotent and preserves row (NEVER hard-delete)", async () => {
    if (!Database) return;
    const db = makeDB(Database);

    db._sqlite
      .prepare(
        `INSERT INTO mkt_gifts (id, name_zh, face_value_cents, active, status)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run("gft_x", "Test", 1000, 1, "active");

    const ctx1 = makeCtx(db, { param: { id: "gft_x" } });
    await handleGiftsDelete(ctx1);
    expect(ctx1._getResp().status).toBe(200);

    const ctx2 = makeCtx(db, { param: { id: "gft_x" } });
    await handleGiftsDelete(ctx2);
    expect(ctx2._getResp().status).toBe(200);

    const raw = db._sqlite
      .prepare("SELECT status, active FROM mkt_gifts WHERE id = ?")
      .get("gft_x");
    expect(raw.status).toBe("archived");
    expect(raw.active).toBe(0);

    const ctx3 = makeCtx(db, { param: { id: "does-not-exist" } });
    await handleGiftsDelete(ctx3);
    expect(ctx3._getResp().status).toBe(404);
  });
});
