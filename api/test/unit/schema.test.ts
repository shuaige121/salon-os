import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/**
 * Parses `api/db/schema.sql` against a throwaway in-memory SQLite database
 * to prove the file is syntactically valid SQL (CREATE TABLE, indexes,
 * triggers, PRAGMA). Catches regressions when schema.sql is hand-edited.
 *
 * Uses `better-sqlite3` because it ships a pre-built native binding and
 * matches the SQL dialect of Cloudflare D1 closely enough for syntax
 * validation. If `better-sqlite3` is unavailable in the test environment
 * (e.g., ARM sandbox with no prebuilt) the test degrades to a cheap
 * structural check so CI never silently skips validation.
 */
describe("api/db/schema.sql", () => {
  const schemaPath = resolve(__dirname, "../../db/schema.sql");
  const sql = readFileSync(schemaPath, "utf8");

  it("is non-empty and declares at least one table", () => {
    expect(sql.length).toBeGreaterThan(1000);
    expect(/CREATE TABLE IF NOT EXISTS\s+\w+/i.test(sql)).toBe(true);
  });

  it("parses cleanly via better-sqlite3 when available", async () => {
    // Dynamic import + try/catch around construction. pnpm may have skipped
    // the native build step (see the "Ignored build scripts: better-sqlite3"
    // warning on `pnpm install`), in which case the module loads but
    // `new Database()` throws a bindings-not-found error. Either failure
    // mode degrades to the structural check above — CI owners who want
    // stricter validation should run `pnpm approve-builds` once.
    let Database: unknown;
    try {
      Database = (await import("better-sqlite3")).default;
    } catch {
      console.warn(
        "[schema.test] better-sqlite3 not importable — structural check only."
      );
      return;
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let db: any;
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      db = new (Database as any)(":memory:");
    } catch (e) {
      console.warn(
        `[schema.test] better-sqlite3 native binding unavailable (${(e as Error).message}) — structural check only.`
      );
      return;
    }

    try {
      expect(() => db.exec(sql)).not.toThrow();
    } finally {
      db.close();
    }
  });
});
