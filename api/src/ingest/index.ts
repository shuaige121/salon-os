import type { Env } from "../types";
import type { IngestResult } from "./types";
import { inferKind, parseJsonl } from "./parse";
import { validateRows } from "./validate";
import { loadEmployees, loadCustomers, loadOrders } from "./loader";

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 500;

export async function runIngest(
  env: Env,
  source: "cron" | "http",
  limit?: number
): Promise<IngestResult> {
  const start = Date.now();
  const effectiveLimit = Math.min(
    Math.max(1, Math.trunc(limit ?? DEFAULT_LIMIT)),
    MAX_LIMIT
  );

  const result: IngestResult = {
    started_at: new Date(start).toISOString(),
    finished_at: "",
    duration_ms: 0,
    files_processed: 0,
    files_failed: 0,
    files_skipped: 0,
    rows_written: 0,
    rows_failed: 0,
    errors: []
  };

  const list = await env.IMPORTS.list({
    prefix: "raw/pending/",
    limit: effectiveLimit
  });

  for (const obj of list.objects) {
    const key = obj.key;
    const kind = inferKind(key);
    if (!kind) {
      result.files_skipped++;
      continue;
    }

    let text: string | null = null;
    try {
      const body = await env.IMPORTS.get(key);
      if (!body) {
        result.errors.push({ key, error: "R2 get returned null" });
        result.files_failed++;
        continue;
      }
      text = await body.text();

      const { rows, bad_lines } = parseJsonl(text);
      const { valid, invalid } = validateRows(kind, rows);
      result.rows_failed += bad_lines + invalid.length;

      let written = 0;
      if (valid.length > 0) {
        if (kind === "employees") written = await loadEmployees(env, valid);
        else if (kind === "customers") written = await loadCustomers(env, valid);
        else if (kind === "orders") written = await loadOrders(env, valid);
      }
      result.rows_written += written;

      const processedKey = key.replace("raw/pending/", "raw/processed/");
      await env.IMPORTS.put(processedKey, text);
      await env.IMPORTS.delete(key);
      result.files_processed++;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      result.errors.push({ key, error: msg });
      result.files_failed++;
      if (text !== null) {
        try {
          const failedKey = key.replace("raw/pending/", "raw/failed/");
          await env.IMPORTS.put(failedKey, text, {
            customMetadata: {
              error: msg.slice(0, 256),
              failed_at: new Date().toISOString(),
              source
            }
          });
          await env.IMPORTS.delete(key);
        } catch {
          /* secondary error — leave file in pending for manual recovery */
        }
      }
    }
  }

  const end = Date.now();
  result.finished_at = new Date(end).toISOString();
  result.duration_ms = end - start;
  return result;
}
