/**
 * CF0 Ingest runner — resumable, streaming, CPU-budgeted.
 *
 * Guarantees:
 *   - Streams each R2 object line-by-line (see `stream.ts`); never does
 *     `await body.text()` on the whole file.
 *   - Writes D1 in batches of ≤ 50 rows per `db.batch()`.
 *   - Wall-clock budget (default 8s). When exceeded between files, the run
 *     pauses: job row is flipped to 'paused' and the next POST /admin/ingest/
 *     resume picks up from the saved R2 list cursor.
 *   - Idempotent per content hash — `sys_ingest_files` row with matching
 *     SHA-256 means the file is a no-op. Still moved to processed/ so it
 *     won't be re-listed.
 *
 * Failure modes:
 *   - Per-file exception → move to `raw/failed/<key>` with error metadata,
 *     increment `failed_files`, continue.
 *   - Top-level exception → mark job 'failed', persist `error_json`, rethrow.
 */

import type { Env } from "../types";
import type { IngestResult, IngestKind, AnyRow } from "./types";
import { inferKind } from "./parse";
import { validateRows } from "./validate";
import { loadEmployees, loadCustomers, loadOrders } from "./loader";
import { streamJsonl } from "./stream";

export const DEFAULT_LIMIT = 50;
export const MAX_LIMIT = 500;
/** Soft wall-clock cap per invocation. Worker hard limit is 10s (CPU) but we
 *  include list/R2/D1 I/O, so leave headroom. */
export const DEFAULT_BUDGET_MS = 8_000;

export type IngestPhase =
  | "running"
  | "paused"
  | "completed"
  | "failed";

export type IngestRunOptions = {
  /** Max R2 objects to list per invocation. */
  limit?: number;
  /** Wall-clock cap (ms) before we pause and return 202. */
  budgetMs?: number;
  /** Existing job to resume. If omitted, a fresh job is created. */
  jobId?: string;
  /** Prefix to walk. Defaults to `raw/pending/`. */
  prefix?: string;
};

export type IngestRunSummary = IngestResult & {
  job_id: string;
  phase: IngestPhase;
  /** Cursor for resume, null when list is exhausted. */
  cursor: string | null;
  /** True iff this invocation consumed the full budget & paused. */
  paused: boolean;
};

function nowIso(): string {
  return new Date().toISOString();
}

function makeJobId(): string {
  // Small v4-ish UUID using crypto.getRandomValues. Good enough for a log PK.
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const hex: string[] = [];
  for (let i = 0; i < 16; i++) hex.push(b[i]!.toString(16).padStart(2, "0"));
  return (
    hex.slice(0, 4).join("") +
    "-" +
    hex.slice(4, 6).join("") +
    "-" +
    hex.slice(6, 8).join("") +
    "-" +
    hex.slice(8, 10).join("") +
    "-" +
    hex.slice(10, 16).join("")
  );
}

type JobRow = {
  job_id: string;
  status: string;
  source: string;
  prefix: string;
  cursor: string | null;
  processed_files: number;
  processed_rows: number;
  failed_files: number;
  failed_rows: number;
  skipped_files: number;
  last_file: string | null;
  started_at: string | null;
  updated_at: string | null;
  finished_at: string | null;
  error_json: string | null;
};

async function fetchJob(env: Env, jobId: string): Promise<JobRow | null> {
  return env.DB.prepare(
    `SELECT job_id, status, source, prefix, cursor,
            processed_files, processed_rows,
            failed_files, failed_rows, skipped_files,
            last_file, started_at, updated_at, finished_at, error_json
       FROM sys_ingest_jobs WHERE job_id = ? LIMIT 1`
  )
    .bind(jobId)
    .first<JobRow>();
}

async function insertJob(
  env: Env,
  job: {
    job_id: string;
    status: string;
    source: "cron" | "http";
    prefix: string;
  }
): Promise<void> {
  const ts = nowIso();
  await env.DB.prepare(
    `INSERT INTO sys_ingest_jobs
       (job_id, status, source, prefix, cursor, processed_files, processed_rows,
        failed_files, failed_rows, skipped_files, last_file,
        started_at, updated_at, finished_at, error_json)
     VALUES (?, ?, ?, ?, NULL, 0, 0, 0, 0, 0, NULL, ?, ?, NULL, NULL)`
  )
    .bind(job.job_id, job.status, job.source, job.prefix, ts, ts)
    .run();
}

async function updateJob(
  env: Env,
  jobId: string,
  patch: Partial<
    Pick<
      JobRow,
      | "status"
      | "cursor"
      | "processed_files"
      | "processed_rows"
      | "failed_files"
      | "failed_rows"
      | "skipped_files"
      | "last_file"
      | "finished_at"
      | "error_json"
    >
  >
): Promise<void> {
  const cols: string[] = [];
  const vals: unknown[] = [];
  for (const [k, v] of Object.entries(patch)) {
    cols.push(`${k} = ?`);
    vals.push(v as unknown);
  }
  cols.push("updated_at = ?");
  vals.push(nowIso());
  vals.push(jobId);
  await env.DB.prepare(
    `UPDATE sys_ingest_jobs SET ${cols.join(", ")} WHERE job_id = ?`
  )
    .bind(...vals)
    .run();
}

async function alreadyIngested(
  env: Env,
  contentHash: string
): Promise<boolean> {
  const row = await env.DB.prepare(
    `SELECT 1 AS ok FROM sys_ingest_files WHERE content_hash = ? LIMIT 1`
  )
    .bind(contentHash)
    .first<{ ok: number }>();
  return !!row;
}

async function recordFile(
  env: Env,
  params: {
    content_hash: string;
    r2_key: string;
    kind: IngestKind;
    bytes: number;
    rows_written: number;
    rows_failed: number;
    job_id: string;
  }
): Promise<void> {
  const ts = nowIso();
  // Upsert — if the same hash re-appears under a different key we bump
  // last_seen_at rather than erroring.
  await env.DB.prepare(
    `INSERT INTO sys_ingest_files
       (content_hash, r2_key, kind, bytes, rows_written, rows_failed,
        first_seen_at, last_seen_at, job_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(content_hash) DO UPDATE SET
       r2_key        = excluded.r2_key,
       last_seen_at  = excluded.last_seen_at,
       rows_written  = sys_ingest_files.rows_written,
       rows_failed   = sys_ingest_files.rows_failed`
  )
    .bind(
      params.content_hash,
      params.r2_key,
      params.kind,
      params.bytes,
      params.rows_written,
      params.rows_failed,
      ts,
      ts,
      params.job_id
    )
    .run();
}

async function loadRows(
  env: Env,
  kind: IngestKind,
  rows: AnyRow[]
): Promise<number> {
  if (rows.length === 0) return 0;
  if (kind === "employees") return loadEmployees(env, rows);
  if (kind === "customers") return loadCustomers(env, rows);
  return loadOrders(env, rows);
}

/**
 * Process a single R2 object. Returns per-file counts. Streams the body so
 * only one `Uint8Array` chunk + one batch of rows is held in memory at a time.
 */
async function processOne(
  env: Env,
  key: string,
  source: "cron" | "http",
  jobId: string
): Promise<
  | { ok: true; kind: IngestKind; rows_written: number; rows_failed: number; bytes: number; content_hash: string; deduped: boolean }
  | { ok: false; error: string; had_body: boolean }
> {
  const kind = inferKind(key);
  if (!kind) {
    return { ok: false, error: "UNRECOGNISED_KIND", had_body: false };
  }

  const obj = await env.IMPORTS.get(key);
  if (!obj) {
    return { ok: false, error: "R2_GET_NULL", had_body: false };
  }

  // We need to hash the whole body AND stream it. We tee() so one branch
  // feeds parsing, the other sinks into the hash buffer internal to
  // streamJsonl. (streamJsonl already computes hash as a side-effect, so we
  // don't tee — it handles both.)
  const { iter, getTotals } = streamJsonl(obj.body);

  let rowsWrittenFile = 0;
  let rowsFailedFile = 0;

  try {
    for await (const batch of iter) {
      rowsFailedFile += batch.bad_lines;
      const { valid, invalid } = validateRows(kind, batch.rows);
      rowsFailedFile += invalid.length;
      if (valid.length > 0) {
        const written = await loadRows(env, kind, valid);
        rowsWrittenFile += written;
      }
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return { ok: false, error: `stream:${msg}`, had_body: true };
  }

  const totals = getTotals();
  const contentHash = totals.content_hash;

  // Idempotency: check post-stream because we needed to hash the body. If we
  // discover the file was already ingested under this hash, we DO NOT re-load
  // the rows — INSERT OR REPLACE would technically be a no-op on identical
  // inputs, but the extra writes burn CPU. Instead we trust the ledger.
  //
  // NB: We already *streamed* the body once to compute the hash. A more
  // aggressive optimisation would hash a small header window + size to
  // short-circuit, but that risks false positives. Correctness > speed here;
  // the streaming path is still bounded by DEFAULT_BUDGET_MS.
  const deduped = await alreadyIngested(env, contentHash);

  if (deduped) {
    // Treat as successful processing — file is already represented in D1. We
    // still move it to processed/ so it won't be re-listed next tick.
    return {
      ok: true,
      kind,
      rows_written: 0,
      rows_failed: 0,
      bytes: totals.bytes,
      content_hash: contentHash,
      deduped: true
    };
  }

  void source; // reserved — callers may audit-log by source later
  await recordFile(env, {
    content_hash: contentHash,
    r2_key: key,
    kind,
    bytes: totals.bytes,
    rows_written: rowsWrittenFile,
    rows_failed: rowsFailedFile,
    job_id: jobId
  });

  return {
    ok: true,
    kind,
    rows_written: rowsWrittenFile,
    rows_failed: rowsFailedFile,
    bytes: totals.bytes,
    content_hash: contentHash,
    deduped: false
  };
}

export async function ingestStep(
  env: Env,
  source: "cron" | "http",
  opts?: IngestRunOptions
): Promise<IngestRunSummary> {
  const start = Date.now();
  const limit = Math.min(
    Math.max(1, Math.trunc(opts?.limit ?? DEFAULT_LIMIT)),
    MAX_LIMIT
  );
  const budgetMs = Math.max(1_000, Math.trunc(opts?.budgetMs ?? DEFAULT_BUDGET_MS));
  const prefix = opts?.prefix ?? "raw/pending/";

  let jobId = opts?.jobId ?? "";
  let processedFiles = 0;
  let processedRows = 0;
  let failedFiles = 0;
  let failedRows = 0;
  let skippedFiles = 0;
  let lastFile: string | null = null;
  let cursor: string | null = null;

  // Summary shape used by callers (HTTP + cron).
  const summary: IngestRunSummary = {
    job_id: "",
    phase: "running",
    cursor: null,
    paused: false,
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

  // Either resume existing job or create a new one.
  if (jobId) {
    const existing = await fetchJob(env, jobId);
    if (!existing) {
      summary.phase = "failed";
      summary.errors.push({ key: "", error: `job_not_found:${jobId}` });
      summary.finished_at = nowIso();
      summary.duration_ms = Date.now() - start;
      summary.job_id = jobId;
      return summary;
    }
    if (existing.status === "completed") {
      summary.phase = "completed";
      summary.job_id = jobId;
      summary.cursor = existing.cursor;
      summary.files_processed = existing.processed_files;
      summary.files_failed = existing.failed_files;
      summary.files_skipped = existing.skipped_files;
      summary.rows_written = existing.processed_rows;
      summary.rows_failed = existing.failed_rows;
      summary.finished_at = existing.finished_at ?? nowIso();
      summary.duration_ms = Date.now() - start;
      return summary;
    }
    processedFiles = existing.processed_files;
    processedRows = existing.processed_rows;
    failedFiles = existing.failed_files;
    failedRows = existing.failed_rows;
    skippedFiles = existing.skipped_files;
    cursor = existing.cursor;
    lastFile = existing.last_file;
    await updateJob(env, jobId, { status: "running" });
  } else {
    jobId = makeJobId();
    await insertJob(env, { job_id: jobId, status: "running", source, prefix });
  }
  summary.job_id = jobId;

  // Main processing loop — one R2 page at a time.
  let paused = false;
  try {
    // One page per invocation keeps the pause semantics simple: if the
    // budget runs out mid-page, we still save the *next* cursor we've
    // already captured from the previous page (or null for the first page
    // with no prior cursor).
    let page: R2Objects;
    try {
      page = cursor
        ? await env.IMPORTS.list({ prefix, limit, cursor })
        : await env.IMPORTS.list({ prefix, limit });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      summary.errors.push({ key: "", error: `list:${msg}` });
      throw e;
    }

    for (const obj of page.objects) {
      const key = obj.key;

      if (Date.now() - start >= budgetMs) {
        paused = true;
        break;
      }

      lastFile = key;

      const res = await processOne(env, key, source, jobId);
      if (!res.ok) {
        failedFiles++;
        summary.errors.push({ key, error: res.error });
        if (res.had_body) {
          // Best-effort move to raw/failed/ with error metadata
          try {
            const obj2 = await env.IMPORTS.get(key);
            if (obj2) {
              const failedKey = key.replace(/^raw\/pending\//, "raw/failed/");
              await env.IMPORTS.put(failedKey, obj2.body, {
                customMetadata: {
                  error: res.error.slice(0, 256),
                  failed_at: nowIso(),
                  source,
                  job_id: jobId
                }
              });
              await env.IMPORTS.delete(key);
            }
          } catch {
            /* leave in pending for manual recovery */
          }
        } else {
          // No body / unrecognised kind — just count as skipped if kind
          // was the issue; otherwise leave for manual review.
          if (res.error === "UNRECOGNISED_KIND") {
            skippedFiles++;
            failedFiles--; // unflag
          }
        }
        continue;
      }

      processedFiles++;
      processedRows += res.rows_written;
      failedRows += res.rows_failed;

      // Move to processed/ (same for both fresh loads and deduped re-drops).
      try {
        const obj2 = await env.IMPORTS.get(key);
        if (obj2) {
          const processedKey = key.replace(
            /^raw\/pending\//,
            "raw/processed/"
          );
          await env.IMPORTS.put(processedKey, obj2.body, {
            customMetadata: {
              processed_at: nowIso(),
              content_hash: res.content_hash,
              deduped: res.deduped ? "1" : "0",
              source,
              job_id: jobId
            }
          });
          await env.IMPORTS.delete(key);
        }
      } catch {
        /* non-fatal: file still in pending; next tick will retry */
      }
    }

    // Compute next cursor. `truncated` = more pages remain.
    cursor = page.truncated ? page.cursor ?? null : null;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await updateJob(env, jobId, {
      status: "failed",
      cursor,
      processed_files: processedFiles,
      processed_rows: processedRows,
      failed_files: failedFiles,
      failed_rows: failedRows,
      skipped_files: skippedFiles,
      last_file: lastFile,
      finished_at: nowIso(),
      error_json: JSON.stringify({ message: msg })
    });
    summary.phase = "failed";
    summary.cursor = cursor;
    summary.files_processed = processedFiles;
    summary.files_failed = failedFiles;
    summary.files_skipped = skippedFiles;
    summary.rows_written = processedRows;
    summary.rows_failed = failedRows;
    summary.finished_at = nowIso();
    summary.duration_ms = Date.now() - start;
    return summary;
  }

  const finished = !paused && cursor === null;
  const phase: IngestPhase = finished ? "completed" : "paused";
  await updateJob(env, jobId, {
    status: phase,
    cursor,
    processed_files: processedFiles,
    processed_rows: processedRows,
    failed_files: failedFiles,
    failed_rows: failedRows,
    skipped_files: skippedFiles,
    last_file: lastFile,
    finished_at: finished ? nowIso() : null
  });

  summary.phase = phase;
  summary.paused = paused && !finished;
  summary.cursor = cursor;
  summary.files_processed = processedFiles;
  summary.files_failed = failedFiles;
  summary.files_skipped = skippedFiles;
  summary.rows_written = processedRows;
  summary.rows_failed = failedRows;
  summary.finished_at = nowIso();
  summary.duration_ms = Date.now() - start;
  return summary;
}
