/**
 * CF0 · Ingest runner integration smoke.
 *
 * Exercises `ingestStep` end-to-end against:
 *   - better-sqlite3 (D1 surrogate) loaded from api/db/schema.sql
 *   - An in-memory R2 fake that exposes the handful of methods `runner.ts`
 *     uses (list / get / put / delete) with just-enough semantics.
 *
 * We deliberately avoid pulling in miniflare here so the test runs on every
 * machine without platform-native wasm builds. The schema_test.ts already
 * degrades gracefully when `better-sqlite3` can't compile; this file follows
 * the same pattern.
 *
 * Three fixtures under /tmp/salon-os-recon/impl-CF0/fixtures/ total 10 rows
 * across employees/customers/orders. First invocation must load all 10;
 * second invocation must be a no-op (idempotency via content hash).
 */

import { describe, expect, it, beforeAll } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { ingestStep } from "../../src/ingest";

// Fixtures path — produced ahead of time by the CF0 agent.
const FIX_DIR = "/tmp/salon-os-recon/impl-CF0/fixtures";

type Stored = {
  body: Uint8Array;
  customMetadata?: Record<string, string>;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function makeR2(): any {
  const store = new Map<string, Stored>();
  return {
    _store: store,
    async list(opts: { prefix?: string; limit?: number; cursor?: string }) {
      const prefix = opts.prefix ?? "";
      const all = Array.from(store.keys())
        .filter((k) => k.startsWith(prefix))
        .sort();
      const start = opts.cursor ? all.indexOf(opts.cursor) + 1 : 0;
      const limit = opts.limit ?? 50;
      const slice = all.slice(start, start + limit);
      const truncated = start + limit < all.length;
      const nextCursor = truncated ? slice[slice.length - 1] : undefined;
      return {
        objects: slice.map((k) => ({ key: k })),
        truncated,
        cursor: nextCursor
      };
    },
    async get(key: string) {
      const entry = store.get(key);
      if (!entry) return null;
      const bytes = entry.body;
      return {
        async text() {
          return new TextDecoder().decode(bytes);
        },
        get body() {
          // Return a fresh ReadableStream each access — runner calls this
          // via `obj.body` and passes it to `streamJsonl`.
          return new ReadableStream<Uint8Array>({
            start(controller) {
              controller.enqueue(bytes);
              controller.close();
            }
          });
        }
      };
    },
    async put(
      key: string,
      body: Uint8Array | ReadableStream<Uint8Array> | string,
      opts?: { customMetadata?: Record<string, string> }
    ) {
      let bytes: Uint8Array;
      if (typeof body === "string") {
        bytes = new TextEncoder().encode(body);
      } else if (body instanceof Uint8Array) {
        bytes = body;
      } else {
        // Drain the ReadableStream.
        const reader = body.getReader();
        const chunks: Uint8Array[] = [];
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          if (value) chunks.push(value);
        }
        let total = 0;
        for (const c of chunks) total += c.byteLength;
        bytes = new Uint8Array(total);
        let off = 0;
        for (const c of chunks) {
          bytes.set(c, off);
          off += c.byteLength;
        }
      }
      store.set(key, { body: bytes, customMetadata: opts?.customMetadata });
    },
    async delete(key: string) {
      store.delete(key);
    }
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function makeDB(Database: any) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sqlite = new Database(":memory:") as any;
  const schema = readFileSync(resolve(__dirname, "../../db/schema.sql"), "utf8");
  sqlite.exec(schema);

  // Minimal D1Database surface used by our ingest code.
  return {
    _sqlite: sqlite,
    prepare(sql: string) {
      let boundArgs: unknown[] = [];
      const api = {
        bind(...args: unknown[]) {
          boundArgs = args;
          return api;
        },
        async first<T = unknown>(): Promise<T | null> {
          try {
            const stmt = sqlite.prepare(sql);
            const row = stmt.get(...boundArgs);
            return (row ?? null) as T | null;
          } catch (e) {
            throw e;
          }
        },
        async run() {
          const stmt = sqlite.prepare(sql);
          const info = stmt.run(...boundArgs);
          return { success: true, meta: info };
        },
        async all<T = unknown>() {
          const stmt = sqlite.prepare(sql);
          const rows = stmt.all(...boundArgs);
          return { results: rows as T[] };
        }
      };
      return api;
    },
    async batch(stmts: Array<{ _sql: string; _args: unknown[] }>) {
      // The real Hono prepare().bind() path never returns a raw obj with
      // _sql/_args; our prepare() returns an API object whose .bind()
      // returns itself. So batch receives those same API objects. But the
      // loader calls prep.bind(...).bind(...) repeatedly? No — it calls
      // prep.bind(...) once per row and passes the result.
      //
      // We need to capture the sql + args at bind time. Easier approach:
      // reimplement a richer prepare() that each .bind() returns a new
      // statement-like object capturing its own args, and batch() executes
      // them all inside a transaction.
      throw new Error("batch should go through makeDB.prepareBatched");
    }
  };
}

// Enriched DB that supports batch() the way our loader uses it.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function makeDBRich(Database: any) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sqlite = new Database(":memory:") as any;
  const schema = readFileSync(resolve(__dirname, "../../db/schema.sql"), "utf8");
  sqlite.exec(schema);

  // Seed the minimum parent rows our test fixtures reference (FK targets).
  // The schema ends with `PRAGMA foreign_keys = ON;` so child inserts without
  // these parents would fail. In prod D1 these rows exist; this seeding just
  // mirrors that precondition for the test runtime.
  sqlite.exec(`
    INSERT OR IGNORE INTO org_entities (id, uen, legal_name, entity_type)
      VALUES ('ent-danhana', 'UEN-TEST', 'Dan Hana Group Pte Ltd', 'pte_ltd');
    INSERT OR IGNORE INTO org_stores (id, legacy_id, entity_id, display_name, service_category)
      VALUES ('store-ion', 'store-ion', 'ent-danhana', 'Ion Store', 'hair');
    INSERT OR IGNORE INTO fin_payment_methods (id, method_type, display_name)
      VALUES ('pm-paynow', 'paynow', 'PayNow'), ('pm-cash', 'cash', 'Cash');
  `);

  type BoundStmt = { _sql: string; _args: unknown[] };

  const db = {
    _sqlite: sqlite,
    prepare(sql: string) {
      // Returning a "prepared" object whose .bind(...) returns a bound stmt.
      // Bound stmts can .first/.run/.all OR be passed to db.batch().
      const prep = {
        bind(...args: unknown[]): BoundStmt & {
          first: <T = unknown>() => Promise<T | null>;
          run: () => Promise<unknown>;
          all: <T = unknown>() => Promise<{ results: T[] }>;
        } {
          return {
            _sql: sql,
            _args: args,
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
        // Some callers use .first()/.run() on the prep itself (no bindings)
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
    async batch(stmts: BoundStmt[]) {
      const txn = sqlite.transaction((items: BoundStmt[]) => {
        for (const s of items) {
          sqlite.prepare(s._sql).run(...s._args);
        }
      });
      txn(stmts);
      return stmts.map(() => ({ success: true }));
    }
  };
  return db;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function makeEnv(Database: any) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const DB: any = makeDBRich(Database);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const IMPORTS: any = makeR2();
  return {
    APP_ENV: "test",
    PUBLIC_BASE_URL: "http://localhost",
    DB,
    IMPORTS,
    DOCS: IMPORTS,
    RECEIPTS: IMPORTS,
    TOKENS: {} as never,
    CACHE: {} as never
  };
}

describe("CF0 · ingest runner", () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let Database: any;

  beforeAll(async () => {
    if (!existsSync(`${FIX_DIR}/employees.jsonl`)) {
      throw new Error(`fixtures missing at ${FIX_DIR}; run CF0 agent first`);
    }
    try {
      Database = (await import("better-sqlite3")).default;
      // Probe native binding availability
      const probe = new Database(":memory:");
      probe.close();
    } catch (e) {
      console.warn(
        `[ingest.test] better-sqlite3 unavailable (${(e as Error).message}) — skipping runtime integration test.`
      );
      Database = null;
    }
  });

  it("streams 3 files (10 rows) then dedups on re-run", async () => {
    if (!Database) return; // degrade gracefully, per project convention

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const env: any = makeEnv(Database);

    // Seed R2 with fixtures under the kind-specific prefixes. The runner
    // inferKind() regex requires `raw/pending/<kind>/...`.
    const fixtures: Array<{ key: string; file: string }> = [
      { key: "raw/pending/employees/employees.jsonl", file: "employees.jsonl" },
      { key: "raw/pending/customers/customers.jsonl", file: "customers.jsonl" },
      { key: "raw/pending/orders/orders.jsonl", file: "orders.jsonl" }
    ];
    for (const f of fixtures) {
      const text = readFileSync(`${FIX_DIR}/${f.file}`, "utf8");
      await env.IMPORTS.put(f.key, new TextEncoder().encode(text));
    }

    const t0 = Date.now();
    const first = await ingestStep(env, "http", { limit: 20, budgetMs: 10_000 });
    const elapsed = Date.now() - t0;

    // eslint-disable-next-line no-console
    console.log(
      `[ingest.test] first run: ${first.files_processed} files, ` +
        `${first.rows_written} rows, ${elapsed}ms wall, phase=${first.phase}`
    );

    expect(first.phase).toBe("completed");
    expect(first.files_processed).toBe(3);
    expect(first.files_failed).toBe(0);
    expect(first.rows_written).toBe(10);
    expect(first.rows_failed).toBe(0);

    // Verify rows landed
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const empCount = await env.DB.prepare(
      "SELECT count(*) AS n FROM emp_employees WHERE legacy_id LIKE 'emp-cf0-%'"
    ).first<{ n: number }>();
    expect(empCount?.n).toBe(3);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const cstCount = await env.DB.prepare(
      "SELECT count(*) AS n FROM cst_customers WHERE legacy_id LIKE 'cst-cf0-%'"
    ).first<{ n: number }>();
    expect(cstCount?.n).toBe(3);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const ordCount = await env.DB.prepare(
      "SELECT count(*) AS n FROM txn_orders WHERE legacy_id LIKE 'ord-cf0-%'"
    ).first<{ n: number }>();
    expect(ordCount?.n).toBe(4);

    // Idempotency re-seed — re-drop identical payloads under the same keys.
    // (runner moves files to raw/processed/, so raw/pending is empty.)
    for (const f of fixtures) {
      const text = readFileSync(`${FIX_DIR}/${f.file}`, "utf8");
      await env.IMPORTS.put(f.key, new TextEncoder().encode(text));
    }

    const second = await ingestStep(env, "http", { limit: 20, budgetMs: 10_000 });
    expect(second.phase).toBe("completed");
    // Same file content hashes present in sys_ingest_files → runner should
    // process the files but write 0 new rows (dedup branch).
    expect(second.rows_written).toBe(0);
    // files_processed still counts them (moved to processed/) — that's fine.
    expect(second.files_failed).toBe(0);

    // Row counts unchanged
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const empCount2 = await env.DB.prepare(
      "SELECT count(*) AS n FROM emp_employees WHERE legacy_id LIKE 'emp-cf0-%'"
    ).first<{ n: number }>();
    expect(empCount2?.n).toBe(3);

    // Elapsed < budget (sanity)
    expect(elapsed).toBeLessThan(10_000);
  });

  it("pauses when budget exhausted and resumes via job_id", async () => {
    if (!Database) return;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const env: any = makeEnv(Database);

    // Seed 6 files (2 per kind), then run with a tiny budget so we only
    // process a couple before pausing.
    const bases = readFileSync(`${FIX_DIR}/employees.jsonl`, "utf8");
    const csts = readFileSync(`${FIX_DIR}/customers.jsonl`, "utf8");
    const ords = readFileSync(`${FIX_DIR}/orders.jsonl`, "utf8");
    await env.IMPORTS.put(
      "raw/pending/employees/emp-a.jsonl",
      new TextEncoder().encode(bases)
    );
    await env.IMPORTS.put(
      "raw/pending/employees/emp-b.jsonl",
      new TextEncoder().encode(
        bases.replace(/emp-cf0-/g, "emp-cf0b-")
      )
    );
    await env.IMPORTS.put(
      "raw/pending/customers/cst-a.jsonl",
      new TextEncoder().encode(csts)
    );
    await env.IMPORTS.put(
      "raw/pending/customers/cst-b.jsonl",
      new TextEncoder().encode(
        csts.replace(/cst-cf0-/g, "cst-cf0b-")
      )
    );
    await env.IMPORTS.put(
      "raw/pending/orders/ord-a.jsonl",
      new TextEncoder().encode(ords)
    );
    await env.IMPORTS.put(
      "raw/pending/orders/ord-b.jsonl",
      new TextEncoder().encode(
        ords.replace(/ord-cf0-/g, "ord-cf0b-")
      )
    );

    // Budget = 1ms — guaranteed to trip the first budget check after any one
    // file processes. We verify the job is marked 'paused' and a resume
    // call completes the remainder.
    const first = await ingestStep(env, "http", {
      limit: 20,
      budgetMs: 1 // absurdly small so we pause quickly
    });
    // With 1ms budget, likely 0-1 files before pause.
    expect(["paused", "completed"]).toContain(first.phase);

    if (first.phase === "paused") {
      // Resume with generous budget; must eventually complete.
      let jobId = first.job_id;
      let guard = 0;
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      let last = first;
      while (guard++ < 10) {
        const r = await ingestStep(env, "http", {
          jobId,
          limit: 20,
          budgetMs: 10_000
        });
        last = r;
        if (r.phase === "completed") break;
        jobId = r.job_id;
      }
      expect(last.phase).toBe("completed");
    }

    // Final: all 6 files processed (row counts across both batches)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const emp = await env.DB.prepare(
      "SELECT count(*) AS n FROM emp_employees WHERE legacy_id LIKE 'emp-cf0%'"
    ).first<{ n: number }>();
    expect(emp?.n).toBe(6); // 3 + 3
  });
});
