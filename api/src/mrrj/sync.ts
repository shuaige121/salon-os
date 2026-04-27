import type { Env } from "../types";
import {
  DEFAULT_MRRJ_ENDPOINTS,
  fetchMrrjEndpoint,
  parseMrrjEndpoints,
  type MrrjEndpoint,
  type MrrjRecord
} from "./client";

type SyncMode = "scheduled" | "manual";
type RunStatus = "started" | "skipped" | "ok" | "failed";

export type MrrjSyncOptions = {
  mode: SyncMode;
  date?: string;
  full?: boolean;
  dryRun?: boolean;
  endpoints?: MrrjEndpoint[];
  storeIds?: string[];
  requestedBy?: string;
};

export type MrrjSyncResult = {
  ok: boolean;
  runId: string;
  status: RunStatus;
  totalRecords: number;
  insertedRecords: number;
  updatedRecords: number;
  unchangedRecords: number;
  skippedRecords: number;
  error?: string;
};

type Counters = {
  totalRecords: number;
  insertedRecords: number;
  updatedRecords: number;
  unchangedRecords: number;
  skippedRecords: number;
};

type ExistingSyncItem = {
  checksum: string;
};

type StoreIdRow = {
  source_id: string;
};

const ENC = new TextEncoder();

export function yesterdaySgt(): string {
  const nowSgt = new Date(Date.now() + 8 * 3600 * 1000);
  nowSgt.setUTCDate(nowSgt.getUTCDate() - 1);
  return nowSgt.toISOString().slice(0, 10);
}

function nowIso(): string {
  return new Date().toISOString();
}

function newRunId(): string {
  return `mrrj_run_${Date.now().toString(36)}_${crypto.randomUUID()}`;
}

function newItemId(): string {
  return `mrrj_item_${crypto.randomUUID()}`;
}

function csv(raw: string | undefined): string[] {
  return (raw ?? "")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
}

function enabled(env: Env): boolean {
  const raw = (env.MRRJ_SYNC_ENABLED ?? "").trim().toLowerCase();
  return raw === "1" || raw === "true" || raw === "yes";
}

function configuredEndpoints(env: Env, override?: MrrjEndpoint[]): MrrjEndpoint[] {
  if (override?.length) return override;
  return parseMrrjEndpoints(env.MRRJ_SYNC_ENDPOINTS);
}

function configuredStoreIds(env: Env, override?: string[]): string[] {
  return override?.length ? override : csv(env.MRRJ_STORE_IDS);
}

function maxRecords(env: Env): number {
  const parsed = Number.parseInt(env.MRRJ_SYNC_MAX_RECORDS ?? "", 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return 1000;
  return Math.min(parsed, 10_000);
}

function errorText(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  return raw.replace(/password[^,:}]*/gi, "password").slice(0, 500);
}

function json(value: unknown): string {
  return JSON.stringify(value ?? null);
}

function str(record: MrrjRecord, keys: string[]): string | null {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "string" && value.trim()) return value.trim();
    if (typeof value === "number" && Number.isFinite(value)) return String(value);
  }
  return null;
}

function sourceId(endpoint: MrrjEndpoint, record: MrrjRecord, fallback: string): string {
  const endpointKeys: Record<MrrjEndpoint, string[]> = {
    stores: ["id", "storeId", "shopId"],
    employees: ["id", "employeeId"],
    members: ["id", "memberId", "customerId"],
    orders: ["id", "orderId", "orderSn", "billId", "billNo"],
    payments: ["id", "paymentId", "docId", "orderSn"],
    refunds: ["id", "refundId", "orderSn", "billId"],
    attendance: ["id", "attendanceId", "recordId"],
    products: ["id", "productId", "sku"],
    services: ["id", "serveId", "serviceId", "projectId"]
  };
  return str(record, endpointKeys[endpoint]) ?? fallback;
}

function sourceUpdatedAt(record: MrrjRecord): string | null {
  return str(record, ["updatedAt", "updateTime", "modifiedAt", "createTime", "createdAt", "orderDate"]);
}

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", ENC.encode(input));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

async function createRun(
  env: Env,
  opts: Required<Pick<MrrjSyncOptions, "mode" | "full" | "dryRun">> & {
    date: string;
    endpoints: MrrjEndpoint[];
    storeIds: string[];
    requestedBy?: string;
  }
): Promise<string> {
  const runId = newRunId();
  const started = nowIso();
  await env.DB.prepare(
    `INSERT INTO mrrj_sync_runs
       (id, mode, status, dry_run, full_sync, target_date, endpoints_json,
        store_ids_json, started_at, metadata_json, created_at, updated_at)
     VALUES (?, ?, 'started', ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      runId,
      opts.mode,
      opts.dryRun ? 1 : 0,
      opts.full ? 1 : 0,
      opts.date,
      json(opts.endpoints),
      json(opts.storeIds),
      started,
      json({ requested_by: opts.requestedBy ?? null }),
      started,
      started
    )
    .run();
  return runId;
}

async function finishRun(
  env: Env,
  runId: string,
  status: RunStatus,
  counters: Counters,
  error?: string,
  metadata?: unknown
): Promise<void> {
  const finished = nowIso();
  await env.DB.prepare(
    `UPDATE mrrj_sync_runs
     SET status = ?, finished_at = ?, total_records = ?, inserted_records = ?,
         updated_records = ?, unchanged_records = ?, skipped_records = ?,
         error = ?, metadata_json = ?, updated_at = ?
     WHERE id = ?`
  )
    .bind(
      status,
      finished,
      counters.totalRecords,
      counters.insertedRecords,
      counters.updatedRecords,
      counters.unchangedRecords,
      counters.skippedRecords,
      error ?? null,
      metadata === undefined ? null : json(metadata),
      finished,
      runId
    )
    .run();
}

async function recordCursor(
  env: Env,
  runId: string,
  endpoint: MrrjEndpoint,
  storeId: string,
  date: string
): Promise<void> {
  await env.DB.prepare(
    `INSERT INTO mrrj_sync_cursors
       (source, endpoint, source_store_id, cursor_key, cursor_value, last_run_id, last_success_at, updated_at)
     VALUES ('mrrj', ?, ?, 'last_success_date', ?, ?, ?, ?)
     ON CONFLICT(source, endpoint, source_store_id, cursor_key)
     DO UPDATE SET cursor_value = excluded.cursor_value,
                   last_run_id = excluded.last_run_id,
                   last_success_at = excluded.last_success_at,
                   updated_at = excluded.updated_at`
  )
    .bind(endpoint, storeId, date, runId, nowIso(), nowIso())
    .run();
}

async function recordItem(
  env: Env,
  runId: string,
  endpoint: MrrjEndpoint,
  storeId: string,
  record: MrrjRecord,
  fallback: string
): Promise<"inserted" | "updated" | "unchanged"> {
  const raw = json(record);
  const checksum = await sha256Hex(raw);
  const sid = sourceId(endpoint, record, fallback);
  const existing = await env.DB.prepare(
    "SELECT checksum FROM mrrj_sync_items WHERE endpoint = ? AND source_store_id = ? AND source_id = ?"
  )
    .bind(endpoint, storeId, sid)
    .first<ExistingSyncItem>();
  const action = !existing ? "inserted" : existing.checksum === checksum ? "unchanged" : "updated";
  const timestamp = nowIso();

  if (!existing) {
    await env.DB.prepare(
      `INSERT INTO mrrj_sync_items
         (id, run_id, endpoint, source_store_id, source_id, source_updated_at,
          checksum, status, action, raw_json, first_seen_at, last_seen_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'ok', ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        newItemId(),
        runId,
        endpoint,
        storeId,
        sid,
        sourceUpdatedAt(record),
        checksum,
        action,
        raw,
        timestamp,
        timestamp,
        timestamp,
        timestamp
      )
      .run();
    return action;
  }

  await env.DB.prepare(
    `UPDATE mrrj_sync_items
     SET run_id = ?, source_updated_at = ?, checksum = ?, status = 'ok',
         action = ?, raw_json = ?, last_seen_at = ?, updated_at = ?
     WHERE endpoint = ? AND source_store_id = ? AND source_id = ?`
  )
    .bind(runId, sourceUpdatedAt(record), checksum, action, raw, timestamp, timestamp, endpoint, storeId, sid)
    .run();
  return action;
}

async function recentStoreIdsFromLedger(env: Env): Promise<string[]> {
  const res = await env.DB.prepare(
    "SELECT source_id FROM mrrj_sync_items WHERE endpoint = 'stores' AND status = 'ok' ORDER BY last_seen_at DESC LIMIT 100"
  ).all<StoreIdRow>();
  return [...new Set((res.results ?? []).map((r) => r.source_id).filter(Boolean))];
}

async function syncEndpoint(
  env: Env,
  runId: string,
  endpoint: MrrjEndpoint,
  storeId: string,
  date: string,
  full: boolean,
  dryRun: boolean,
  counters: Counters,
  limit: number,
  derivedStoreIds: Set<string>
): Promise<void> {
  for await (const page of fetchMrrjEndpoint(env, { endpoint, storeId, date, full, pageSize: 100 })) {
    let index = 0;
    for (const record of page.records) {
      if (counters.totalRecords >= limit) return;
      counters.totalRecords += 1;
      if (endpoint === "stores") {
        const sid = sourceId("stores", record, `store:${page.page}:${index}`);
        if (sid) derivedStoreIds.add(sid);
      }
      if (dryRun) {
        counters.skippedRecords += 1;
      } else {
        const action = await recordItem(env, runId, endpoint, storeId, record, `${endpoint}:${page.page}:${index}`);
        if (action === "inserted") counters.insertedRecords += 1;
        if (action === "updated") counters.updatedRecords += 1;
        if (action === "unchanged") counters.unchangedRecords += 1;
      }
      index += 1;
    }
    if (page.records.length === 0 || counters.totalRecords >= limit) break;
  }
  if (!dryRun) await recordCursor(env, runId, endpoint, storeId, date);
}

export async function runMrrjSync(env: Env, input: MrrjSyncOptions): Promise<MrrjSyncResult> {
  const date = input.date ?? yesterdaySgt();
  const endpoints = configuredEndpoints(env, input.endpoints);
  const storeIds = configuredStoreIds(env, input.storeIds);
  const full = input.full ?? false;
  const dryRun = input.dryRun ?? input.mode === "manual";
  const runId = await createRun(env, {
    mode: input.mode,
    date,
    endpoints,
    storeIds,
    full,
    dryRun,
    requestedBy: input.requestedBy
  });
  const counters: Counters = {
    totalRecords: 0,
    insertedRecords: 0,
    updatedRecords: 0,
    unchangedRecords: 0,
    skippedRecords: 0
  };

  if (!enabled(env)) {
    await finishRun(env, runId, "skipped", counters, "MRRJ_SYNC_DISABLED", {
      enabled_var: "MRRJ_SYNC_ENABLED"
    });
    return { ok: true, runId, status: "skipped", ...counters, error: "MRRJ_SYNC_DISABLED" };
  }
  if (!env.MRRJ_MOBILE || !env.MRRJ_PASSWORD) {
    await finishRun(env, runId, "failed", counters, "MRRJ_CREDENTIALS_MISSING");
    return { ok: false, runId, status: "failed", ...counters, error: "MRRJ_CREDENTIALS_MISSING" };
  }

  try {
    const limit = maxRecords(env);
    const derivedStoreIds = new Set<string>();
    const runStoresFirst = endpoints.includes("stores");
    if (runStoresFirst) {
      await syncEndpoint(env, runId, "stores", "", date, true, dryRun, counters, limit, derivedStoreIds);
    }

    const ledgerStoreIds = storeIds.length ? [] : await recentStoreIdsFromLedger(env);
    const effectiveStoreIds = storeIds.length
      ? storeIds
      : [...derivedStoreIds, ...ledgerStoreIds].filter(Boolean);
    const scopedStoreIds = effectiveStoreIds.length ? [...new Set(effectiveStoreIds)] : [""];
    const remaining = endpoints.filter((endpoint) => endpoint !== "stores");
    for (const endpoint of remaining) {
      for (const storeId of scopedStoreIds) {
        if (counters.totalRecords >= limit) break;
        await syncEndpoint(env, runId, endpoint, storeId, date, full, dryRun, counters, limit, derivedStoreIds);
      }
    }

    await finishRun(env, runId, "ok", counters, undefined, {
      max_records: limit,
      effective_store_count: scopedStoreIds.filter(Boolean).length,
      endpoints,
      dry_run: dryRun
    });
    return { ok: true, runId, status: "ok", ...counters };
  } catch (error) {
    const message = errorText(error);
    await finishRun(env, runId, "failed", counters, message);
    return { ok: false, runId, status: "failed", ...counters, error: message };
  }
}

export async function listMrrjSyncRuns(env: Env, limit = 20): Promise<unknown[]> {
  const capped = Math.min(Math.max(limit, 1), 100);
  const res = await env.DB.prepare(
    `SELECT id, mode, status, dry_run, full_sync, target_date, endpoints_json,
            store_ids_json, started_at, finished_at, total_records,
            inserted_records, updated_records, unchanged_records, skipped_records,
            error, metadata_json
       FROM mrrj_sync_runs
      ORDER BY started_at DESC
      LIMIT ?`
  )
    .bind(capped)
    .all();
  return res.results ?? [];
}

export async function listMrrjSyncItems(env: Env, limit = 50): Promise<unknown[]> {
  const capped = Math.min(Math.max(limit, 1), 100);
  const res = await env.DB.prepare(
    `SELECT id, run_id, endpoint, source_store_id, source_id, source_updated_at,
            checksum, target_table, target_id, status, action, error,
            first_seen_at, last_seen_at
       FROM mrrj_sync_items
      ORDER BY last_seen_at DESC
      LIMIT ?`
  )
    .bind(capped)
    .all();
  return res.results ?? [];
}

export function defaultMrrjRunOptions(env: Env): { endpoints: MrrjEndpoint[]; storeIds: string[] } {
  return {
    endpoints: configuredEndpoints(env),
    storeIds: configuredStoreIds(env)
  };
}
