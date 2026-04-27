import { beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import app, { scheduled } from "../../src/index";
import { runMrrjSync } from "../../src/mrrj/sync";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let Database: any;

beforeAll(async () => {
  try {
    Database = (await import("better-sqlite3")).default;
  } catch (e) {
    console.warn(
      `[lean-mrrj-sync.test] better-sqlite3 unavailable (${(e as Error).message}) — skipping.`
    );
  }
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function makeDB(): any {
  if (!Database) return null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sqlite = new Database(":memory:") as any;
  sqlite.exec(readFileSync(resolve(__dirname, "../../db/schema.sql"), "utf8"));
  sqlite.exec(readFileSync(resolve(__dirname, "../../db/seed.lean.sql"), "utf8"));
  sqlite.pragma("foreign_keys = ON");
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

function kv() {
  const map = new Map<string, string>();
  return {
    async get(key: string, type?: "json") {
      const value = map.get(key) ?? null;
      return type === "json" && value ? JSON.parse(value) : value;
    },
    async put(key: string, value: string) {
      map.set(key, value);
    },
    async delete(key: string) {
      map.delete(key);
    }
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function makeEnv(db: any) {
  return {
    APP_ENV: "test",
    PUBLIC_BASE_URL: "http://localhost",
    JWT_SECRET: "test-secret",
    INGEST_SECRET: "sync-secret",
    MRRJ_SYNC_ENABLED: "0",
    DB: db,
    TOKENS: kv(),
    CACHE: kv(),
    IMPORTS: {},
    DOCS: {},
    RECEIPTS: {}
  };
}

describe("MRRJ lean sync guardrails", () => {
  it("records a skipped run when sync is disabled", async () => {
    const db = makeDB();
    if (!db) return;
    const env = makeEnv(db);

    const result = await runMrrjSync(env, { mode: "manual", date: "2026-04-24", dryRun: true });
    expect(result.ok).toBe(true);
    expect(result.status).toBe("skipped");

    const row = await db
      .prepare("SELECT status, error, dry_run FROM mrrj_sync_runs WHERE id = ?")
      .bind(result.runId)
      .first<{ status: string; error: string; dry_run: number }>();
    expect(row).toEqual({ status: "skipped", error: "MRRJ_SYNC_DISABLED", dry_run: 1 });
  });

  it("exposes manual run and status endpoints behind the sync secret", async () => {
    const db = makeDB();
    if (!db) return;
    const env = makeEnv(db);

    const unauthorized = await app.request("/api/admin/mrrj-sync/runs", undefined, env);
    expect(unauthorized.status).toBe(401);

    const run = await app.request(
      "/api/admin/mrrj-sync/run",
      {
        method: "POST",
        headers: {
          authorization: "Bearer sync-secret",
          "content-type": "application/json"
        },
        body: JSON.stringify({ date: "2026-04-24", endpoints: ["stores"], dry_run: true })
      },
      env
    );
    expect(run.status).toBe(200);
    const body = (await run.json()) as { status: string; runId: string };
    expect(body.status).toBe("skipped");
    expect(body.runId).toMatch(/^mrrj_run_/);

    const runs = await app.request(
      "/api/admin/mrrj-sync/runs",
      { headers: { authorization: "Bearer sync-secret" } },
      env
    );
    expect(runs.status).toBe(200);
    const runsBody = (await runs.json()) as { runs: unknown[] };
    expect(runsBody.runs.length).toBe(1);
  });

  it("mounts a scheduled handler on the exported Hono worker", async () => {
    const db = makeDB();
    if (!db) return;
    const env = makeEnv(db);
    const pending: Promise<unknown>[] = [];
    const ctx = {
      waitUntil(promise: Promise<unknown>) {
        pending.push(promise);
      },
      passThroughOnException() {}
    } as ExecutionContext;

    expect(typeof scheduled).toBe("function");
    expect(typeof (app as unknown as { scheduled?: unknown }).scheduled).toBe("function");
    await scheduled({} as ScheduledController, env, ctx);
    await Promise.all(pending);

    const count = await db
      .prepare("SELECT COUNT(*) AS n FROM mrrj_sync_runs WHERE mode = 'scheduled'")
      .first<{ n: number }>();
    expect(count?.n).toBe(1);
  });
});
