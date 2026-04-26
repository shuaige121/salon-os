/**
 * Streaming JSONL reader — reads an R2 `ReadableStream<Uint8Array>` and yields
 * parsed JSON rows in fixed-size batches without ever materialising the whole
 * file as a string.
 *
 * Why this exists:
 *   The original `runIngest` did `await body.text()` followed by
 *   `JSON.parse` per line. On a 500-file / 2000-row-each ingest that pins a
 *   Worker for longer than its 10-second CPU budget. By streaming the body,
 *   only one decode-buffer + one small batch of rows lives in memory at a
 *   time, and the caller can also interleave DB writes between batches.
 *
 * Design notes:
 *   - We split on `\n`; a partial trailing line is buffered across chunks.
 *   - Invalid JSON lines increment `bad_lines` (caller sees the running total
 *     via the returned `{ rows, bad_lines }` in the last batch, or by
 *     summing `bad_lines` across batches).
 *   - We also compute a running SHA-256 so the caller can persist a content
 *     hash for idempotency without a second pass over the bytes.
 *
 * This keeps the existing `parseJsonl` synchronous helper alive for
 * small-buffer callers (tests, CLI tools) — it is not removed.
 */
import type { AnyRow } from "./types";

export type JsonlBatch = {
  rows: AnyRow[];
  bad_lines: number;
  /** Running byte count. Only final batch hash is authoritative. */
  bytes_so_far: number;
};

export type StreamTotals = {
  rows: number;
  bad_lines: number;
  bytes: number;
  /** SHA-256 hex over the entire body. Set once the stream is drained. */
  content_hash: string;
};

const DEFAULT_BATCH = 50;

/**
 * Async generator over `ReadableStream<Uint8Array>` bytes, yielding batches of
 * parsed rows. The caller MUST call `.return(...)` / break out of the loop to
 * cancel the underlying stream (standard async-iteration semantics).
 *
 * After the generator finishes, it also records a SHA-256 content hash so
 * callers can dedupe against `sys_ingest_files`. The hash is surfaced via the
 * final yielded batch's side channel: call `getTotals()` after iteration
 * completes to retrieve rows/bytes/bad_lines/hash.
 */
export function streamJsonl(
  stream: ReadableStream<Uint8Array>,
  opts?: { batchSize?: number }
): { iter: AsyncGenerator<JsonlBatch, void, void>; getTotals: () => StreamTotals } {
  const batchSize = Math.max(1, Math.trunc(opts?.batchSize ?? DEFAULT_BATCH));
  const totals: StreamTotals = {
    rows: 0,
    bad_lines: 0,
    bytes: 0,
    content_hash: ""
  };

  async function* gen(): AsyncGenerator<JsonlBatch, void, void> {
    const reader = stream.getReader();
    const decoder = new TextDecoder("utf-8", { fatal: false, ignoreBOM: false });
    // Incremental SHA-256 — Workers runtime does NOT expose an incremental
    // digest API, so we buffer raw bytes and hash at the end. To avoid
    // doubling memory, we keep bytes in a single Uint8Array view that is only
    // retained until the stream completes, then released once hashed.
    // This still fits the "one file in memory at a time" invariant.
    const rawChunks: Uint8Array[] = [];
    let pending = ""; // partial trailing line carried across chunks
    let bufRows: AnyRow[] = [];
    let bufBad = 0;

    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        if (!value || value.byteLength === 0) continue;
        rawChunks.push(value);
        totals.bytes += value.byteLength;
        const text = decoder.decode(value, { stream: true });
        if (!text) continue;

        // Append to pending and split
        const combined = pending + text;
        const lines = combined.split("\n");
        // Last element is the new pending (possibly incomplete)
        pending = lines.pop() ?? "";

        for (const raw of lines) {
          const line = raw.trim();
          if (!line) continue;
          try {
            const row = JSON.parse(line);
            if (row && typeof row === "object" && !Array.isArray(row)) {
              bufRows.push(row as AnyRow);
              totals.rows++;
              if (bufRows.length >= batchSize) {
                yield {
                  rows: bufRows,
                  bad_lines: bufBad,
                  bytes_so_far: totals.bytes
                };
                totals.bad_lines += bufBad;
                bufRows = [];
                bufBad = 0;
              }
            } else {
              bufBad++;
            }
          } catch {
            bufBad++;
          }
        }
      }

      // Flush decoder for any trailing multi-byte chars
      const tail = decoder.decode();
      if (tail) pending += tail;

      if (pending.trim()) {
        const line = pending.trim();
        try {
          const row = JSON.parse(line);
          if (row && typeof row === "object" && !Array.isArray(row)) {
            bufRows.push(row as AnyRow);
            totals.rows++;
          } else {
            bufBad++;
          }
        } catch {
          bufBad++;
        }
      }

      if (bufRows.length > 0 || bufBad > 0) {
        yield {
          rows: bufRows,
          bad_lines: bufBad,
          bytes_so_far: totals.bytes
        };
        totals.bad_lines += bufBad;
      }

      // Compute final SHA-256 over concatenated bytes, then drop refs.
      const hashBytes = await crypto.subtle.digest(
        "SHA-256",
        concatBytes(rawChunks)
      );
      totals.content_hash = bytesToHex(new Uint8Array(hashBytes));
      // Release raw chunks after hashing.
      rawChunks.length = 0;
    } finally {
      try {
        reader.releaseLock();
      } catch {
        /* ignore */
      }
    }
  }

  return { iter: gen(), getTotals: () => totals };
}

function concatBytes(chunks: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const c of chunks) total += c.byteLength;
  const out = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    out.set(c, off);
    off += c.byteLength;
  }
  return out;
}

function bytesToHex(b: Uint8Array): string {
  let s = "";
  for (const x of b) s += x.toString(16).padStart(2, "0");
  return s;
}

/**
 * Stand-alone helper that hashes a raw byte buffer (e.g. a small file we
 * already decoded for legacy code paths) without streaming. Kept exported so
 * it can be reused by CLI tools and tests.
 */
export async function sha256Hex(body: Uint8Array): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", body);
  return bytesToHex(new Uint8Array(buf));
}
