/**
 * Entry worker — handles cron trigger + HTTP force-trigger.
 *
 * - Cron (02:00 SGT): enqueue jobs for all endpoints × all stores × yesterday
 * - HTTP POST /run: manual trigger (gated by CRON_SECRET)
 *     body: { full?: boolean, endpoint?: Endpoint, storeId?: string, date?: string }
 * - HTTP GET /: status (last N runs from scrape_log)
 */

import type { Env, ScrapeJob } from "./types";
import { ALL_ENDPOINTS } from "./types";

// ─────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────
function yesterdaySGT(): string {
  // SGT = UTC+8. We take "now" in UTC, add 8h to get SGT wall-clock,
  // subtract one day, format YYYY-MM-DD.
  const nowSgt = new Date(Date.now() + 8 * 3600 * 1000);
  nowSgt.setUTCDate(nowSgt.getUTCDate() - 1);
  return nowSgt.toISOString().slice(0, 10);
}

function newRunId(): string {
  return `run_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

async function listStores(env: Env): Promise<string[]> {
  const { results } = await env.DB
    .prepare("SELECT id FROM stores WHERE tenant_id = 'default' ORDER BY id")
    .all<{ id: string }>();
  return results.map((r) => r.id);
}

async function enqueueJobs(env: Env, opts: {
  runId: string;
  endpoints?: string[];
  storeIds?: string[];
  date: string;
  full: boolean;
}): Promise<number> {
  const endpoints = (opts.endpoints ?? ALL_ENDPOINTS) as ScrapeJob["endpoint"][];
  const storeIds = opts.storeIds && opts.storeIds.length > 0
    ? opts.storeIds
    : await listStores(env);

  if (storeIds.length === 0) {
    // bootstrap: no stores yet → enqueue one "stores" job with a sentinel store_id=""
    // consumer handles this by doing a global stores pull
    await env.SCRAPE_QUEUE.send({
      runId: opts.runId,
      endpoint: "stores",
      storeId: "",
      date: opts.date,
      full: true,
      attempt: 1,
    });
    return 1;
  }

  const jobs: ScrapeJob[] = [];
  for (const endpoint of endpoints) {
    for (const storeId of storeIds) {
      jobs.push({
        runId: opts.runId,
        endpoint,
        storeId,
        date: opts.date,
        full: opts.full,
        attempt: 1,
      });
    }
  }

  // Batch send (CF Queue caps batch at 100 msgs per call)
  for (let i = 0; i < jobs.length; i += 100) {
    const batch = jobs.slice(i, i + 100).map((job) => ({ body: job }));
    await env.SCRAPE_QUEUE.sendBatch(batch);
  }
  return jobs.length;
}

async function logRunStart(env: Env, runId: string, total: number): Promise<void> {
  await env.DB
    .prepare(
      `INSERT INTO scrape_log (run_id, endpoint, status, record_count, started_at)
       VALUES (?, '__dispatch__', 'ok', ?, strftime('%Y-%m-%dT%H:%M:%fZ','now'))`,
    )
    .bind(runId, total)
    .run();
}

// ─────────────────────────────────────────────────────────────
// Exports
// ─────────────────────────────────────────────────────────────
export default {
  // ─── Cron ────────────────────────────────────────────────
  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext) {
    const runId = newRunId();
    const date = yesterdaySGT();
    ctx.waitUntil((async () => {
      const total = await enqueueJobs(env, { runId, date, full: false });
      await logRunStart(env, runId, total);
    })());
  },

  // ─── HTTP ────────────────────────────────────────────────
  async fetch(req: Request, env: Env, _ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);

    if (req.method === "GET" && url.pathname === "/") {
      const { results } = await env.DB
        .prepare(
          `SELECT run_id, endpoint, store_id, target_date, status, record_count, started_at, finished_at, error
             FROM scrape_log
             ORDER BY id DESC
             LIMIT 50`,
        )
        .all();
      return Response.json({ ok: true, recent: results });
    }

    if (req.method === "POST" && url.pathname === "/run") {
      const authHeader = req.headers.get("Authorization") ?? "";
      const token = authHeader.replace(/^Bearer\s+/i, "");
      if (token !== env.CRON_SECRET) {
        return new Response("unauthorized", { status: 401 });
      }
      const body = (await req.json().catch(() => ({}))) as {
        full?: boolean;
        endpoint?: string;
        storeId?: string;
        date?: string;
      };
      const runId = newRunId();
      const total = await enqueueJobs(env, {
        runId,
        endpoints: body.endpoint ? [body.endpoint] : undefined,
        storeIds: body.storeId ? [body.storeId] : undefined,
        date: body.date ?? yesterdaySGT(),
        full: body.full ?? false,
      });
      await logRunStart(env, runId, total);
      return Response.json({ ok: true, runId, enqueued: total });
    }

    return new Response("not found", { status: 404 });
  },

  // ─── Queue consumer (forwards to ./consumer) ──────────────
  queue: (await import("./consumer")).queue,
};
