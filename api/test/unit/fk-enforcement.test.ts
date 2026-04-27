/**
 * Phase 3 P0 #3 · D1 foreign-key enforcement.
 *
 * The schema ends with `PRAGMA foreign_keys = ON;` but SQLite (and D1 which
 * wraps it) requires that PRAGMA to be set *per connection*. D1 hands us a
 * fresh connection per request, so without an explicit middleware the
 * PRAGMA is never re-applied and child inserts against non-existent parents
 * would succeed silently.
 *
 * Tests:
 *   1. The Hono app has a middleware that calls `DB.exec('PRAGMA
 *      foreign_keys = ON')` on every request (observable via a spy `.exec`).
 *   2. When FKs are on, attempting to INSERT into txn_orders with a bogus
 *      customer_id / store_id raises a FOREIGN KEY constraint violation.
 *   3. Without the PRAGMA (negative control) the same INSERT succeeds —
 *      this proves the PRAGMA is actually what's enforcing.
 */

import { describe, expect, it, beforeAll } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import app from "../../src/index";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let Database: any;

beforeAll(async () => {
  try {
    Database = (await import("better-sqlite3")).default;
    const probe = new Database(":memory:");
    probe.close();
  } catch (e) {
    console.warn(
      `[fk-enforcement.test] better-sqlite3 unavailable (${(e as Error).message}) — skipping`
    );
    Database = null;
  }
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function makeDB(Database: any, opts: { fkPragmaCallsOut: string[] }) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sqlite = new Database(":memory:") as any;
  const schema = readFileSync(
    resolve(__dirname, "../../db/schema.sql"),
    "utf8"
  );
  sqlite.exec(schema);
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
      opts.fkPragmaCallsOut.push(sql);
      sqlite.exec(sql);
      return { count: 0, duration: 0 };
    }
  };
}

describe("Phase 3 P0 #3 · FK PRAGMA middleware + constraint enforcement", () => {
  it("request middleware invokes DB.exec('PRAGMA foreign_keys = ON') on every hit", async () => {
    if (!Database) return;
    const execCalls: string[] = [];
    const DB = makeDB(Database, { fkPragmaCallsOut: execCalls });
    const env = {
      APP_ENV: "test",
      PUBLIC_BASE_URL: "http://localhost",
      TOKENS: {} as never,
      CACHE: {
        async get() {
          return null;
        }
      } as never,
      IMPORTS: {} as never,
      DOCS: {} as never,
      RECEIPTS: {} as never,
      DB,
      JWT_SECRET: "unit"
    };

    // Hit the lightweight /health endpoint a couple of times.
    await app.fetch(
      new Request("http://localhost/health"),
      env as never,
      {
        waitUntil() {
          /* noop */
        },
        passThroughOnException() {
          /* noop */
        }
      } as unknown as ExecutionContext
    );
    await app.fetch(
      new Request("http://localhost/health"),
      env as never,
      {
        waitUntil() {
          /* noop */
        },
        passThroughOnException() {
          /* noop */
        }
      } as unknown as ExecutionContext
    );

    const fkExecs = execCalls.filter((s) =>
      /PRAGMA\s+foreign_keys\s*=\s*ON/i.test(s)
    );
    expect(fkExecs.length).toBeGreaterThanOrEqual(2);
  });

  it("FK violation is rejected when PRAGMA is on (bogus customer_id + store_id)", async () => {
    if (!Database) return;
    const db = new Database(":memory:");
    const schema = readFileSync(
      resolve(__dirname, "../../db/schema.sql"),
      "utf8"
    );
    db.exec(schema);
    db.exec("PRAGMA foreign_keys = ON");

    // Confirm pragma is actually on
    const on = db.prepare("PRAGMA foreign_keys").get() as {
      foreign_keys: number;
    };
    expect(on.foreign_keys).toBe(1);

    // Try to insert a row into txn_orders with non-existent FK targets.
    // txn_orders has NOT-NULL FKs to org_stores, org_entities + nullable
    // FK to cst_customers / emp_employees. `business_date` is a GENERATED
    // column, so it's derived automatically — do not include it here.
    expect(() => {
      db.prepare(
        `INSERT INTO txn_orders
           (id, entity_id, store_id, customer_id, kind, transaction_at,
            gross_cents, net_cents)
         VALUES ('ord-bad', 'ent-bogus', 'store-bogus', 'cust-bogus',
                 'consume', '2026-04-24T00:00:00Z', 10000, 10000)`
      ).run();
    }).toThrow(/FOREIGN KEY constraint failed/i);

    db.close();
  });

  it("negative control — without PRAGMA, the SAME orphaned insert would succeed", async () => {
    if (!Database) return;
    const db = new Database(":memory:");
    const schema = readFileSync(
      resolve(__dirname, "../../db/schema.sql"),
      "utf8"
    );
    db.exec(schema);
    // NOTE: explicitly DO NOT re-run the PRAGMA here. better-sqlite3 keeps
    // PRAGMAs from the schema.sql exec for this connection, so we must
    // turn foreign_keys back OFF to simulate D1's per-connection behavior.
    db.exec("PRAGMA foreign_keys = OFF");

    // Now the same insert must succeed (bogus FK targets, no PRAGMA)
    expect(() => {
      db.prepare(
        `INSERT INTO txn_orders
           (id, entity_id, store_id, customer_id, kind, transaction_at,
            gross_cents, net_cents)
         VALUES ('ord-bad2', 'ent-bogus', 'store-bogus', 'cust-bogus',
                 'consume', '2026-04-24T00:00:00Z', 10000, 10000)`
      ).run();
    }).not.toThrow();

    const row = db
      .prepare("SELECT id FROM txn_orders WHERE id='ord-bad2'")
      .get();
    expect(row).toBeTruthy();

    db.close();
  });
});
