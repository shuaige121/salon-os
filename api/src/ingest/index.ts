/**
 * CF0 — Ingest entry point.
 *
 * Historical shape:
 *   `runIngest(env, source, limit?)` returned an `IngestResult` aggregating
 *   a single pass over `raw/pending/`. That function was NOT routed (no
 *   public caller), so we keep its signature for backward compatibility
 *   (tests / cron handlers that may appear later) but delegate to the new
 *   resumable runner.
 *
 * New shape (preferred):
 *   `ingestStep(env, source, { jobId?, limit?, budgetMs?, prefix? })` →
 *   `IngestRunSummary` with `job_id`, `phase`, `cursor`, `paused`, etc.
 *   Called from `POST /admin/ingest` and `POST /admin/ingest/resume`.
 */

import type { Env } from "../types";
import type { IngestResult } from "./types";
import { ingestStep, DEFAULT_LIMIT, MAX_LIMIT, DEFAULT_BUDGET_MS } from "./runner";

export { ingestStep, DEFAULT_LIMIT, MAX_LIMIT, DEFAULT_BUDGET_MS };
export type {
  IngestRunSummary,
  IngestRunOptions,
  IngestPhase
} from "./runner";

/**
 * Backward-compatible wrapper. Runs a single ingest step and returns the
 * legacy `IngestResult` shape. New callers should prefer `ingestStep`.
 */
export async function runIngest(
  env: Env,
  source: "cron" | "http",
  limit?: number
): Promise<IngestResult> {
  const summary = await ingestStep(env, source, { limit });
  return {
    started_at: summary.started_at,
    finished_at: summary.finished_at,
    duration_ms: summary.duration_ms,
    files_processed: summary.files_processed,
    files_failed: summary.files_failed,
    files_skipped: summary.files_skipped,
    rows_written: summary.rows_written,
    rows_failed: summary.rows_failed,
    errors: summary.errors
  };
}
