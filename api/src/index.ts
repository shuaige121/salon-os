import { Hono } from "hono";
import { cors } from "hono/cors";
import type { Context } from "hono";
import type { Env } from "./types";
import { registerLeanRoutes, type SessionUser } from "./lean/routes";
import { parseMrrjEndpoints, type MrrjEndpoint } from "./mrrj/client";
import { listMrrjSyncItems, listMrrjSyncRuns, runMrrjSync, yesterdaySgt } from "./mrrj/sync";

export type { Env };

const app = new Hono<{ Bindings: Env; Variables: { user: SessionUser } }>();
type Ctx = Context<{ Bindings: Env; Variables: { user: SessionUser } }>;

app.use("*", async (c, next) => {
  try {
    await c.env.DB.exec("PRAGMA foreign_keys = ON");
  } catch (e) {
    console.error("[fk-pragma] failed", e);
  }
  await next();
});

const ALLOWED_ORIGINS = new Set([
  "https://salonosg.com",
  "https://www.salonosg.com",
  "https://salon-os-web.dinggege125.workers.dev",
  "http://localhost:3000"
]);

app.use(
  "*",
  cors({
    origin: (origin) => (origin && ALLOWED_ORIGINS.has(origin) ? origin : ""),
    credentials: true,
    allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowHeaders: ["Authorization", "Content-Type", "x-store-id", "x-request-id"]
  })
);

app.get("/", (c) =>
  c.json({
    service: "salon-os-api",
    mode: "lean-os",
    env: c.env.APP_ENV,
    status: "live"
  })
);

app.get("/health", async (c) => {
  let dbOk = false;
  let tables = 0;
  try {
    const r = await c.env.DB.prepare("SELECT 1 AS ok").first<{ ok: number }>();
    dbOk = r?.ok === 1;
    const t = await c.env.DB.prepare(
      "SELECT COUNT(*) AS count FROM sqlite_master WHERE type = 'table'"
    ).first<{ count: number }>();
    tables = t?.count ?? 0;
  } catch (e) {
    console.error("DB probe failed", e);
  }
  return c.json({
    ok: true,
    ts: new Date().toISOString(),
    env: c.env.APP_ENV,
    schema: "lean-os",
    bindings: {
      TOKENS: !!c.env.TOKENS,
      CACHE: !!c.env.CACHE,
      IMPORTS: !!c.env.IMPORTS,
      DOCS: !!c.env.DOCS,
      RECEIPTS: !!c.env.RECEIPTS,
      DB: !!c.env.DB
    },
    probes: { db: dbOk, table_count: tables }
  });
});

registerLeanRoutes(app);

function bearerToken(header: string | undefined): string {
  if (!header) return "";
  return header.replace(/^Bearer\s+/i, "").trim();
}

function mrrjAdminSecret(c: Ctx): Response | null {
  const configured = c.env.MRRJ_SYNC_SECRET ?? c.env.INGEST_SECRET;
  if (!configured) {
    return Response.json({ ok: false, error: "MRRJ_SYNC_SECRET_NOT_CONFIGURED" }, { status: 503 });
  }
  const supplied = bearerToken(c.req.header("authorization")) || c.req.header("x-mrrj-sync-secret") || "";
  if (supplied !== configured) {
    return Response.json({ ok: false, error: "UNAUTHORIZED" }, { status: 401 });
  }
  return null;
}

function bodyEndpoints(value: unknown): MrrjEndpoint[] | undefined {
  if (Array.isArray(value)) return parseMrrjEndpoints(value.map(String).join(","));
  if (typeof value === "string") return parseMrrjEndpoints(value);
  return undefined;
}

function bodyStoreIds(value: unknown): string[] | undefined {
  if (Array.isArray(value)) return value.map(String).map((v) => v.trim()).filter(Boolean);
  if (typeof value === "string") return value.split(",").map((v) => v.trim()).filter(Boolean);
  return undefined;
}

app.get("/api/admin/mrrj-sync/runs", async (c) => {
  const blocked = mrrjAdminSecret(c);
  if (blocked) return blocked;
  const limit = Number.parseInt(c.req.query("limit") ?? "20", 10);
  return c.json({ ok: true, runs: await listMrrjSyncRuns(c.env, limit) });
});

app.get("/api/admin/mrrj-sync/items", async (c) => {
  const blocked = mrrjAdminSecret(c);
  if (blocked) return blocked;
  const limit = Number.parseInt(c.req.query("limit") ?? "50", 10);
  return c.json({ ok: true, items: await listMrrjSyncItems(c.env, limit) });
});

app.post("/api/admin/mrrj-sync/run", async (c) => {
  const blocked = mrrjAdminSecret(c);
  if (blocked) return blocked;
  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  const result = await runMrrjSync(c.env, {
    mode: "manual",
    date: typeof body.date === "string" ? body.date : undefined,
    full: body.full === true,
    dryRun: body.dry_run !== false && body.dryRun !== false,
    endpoints: bodyEndpoints(body.endpoints),
    storeIds: bodyStoreIds(body.store_ids ?? body.storeIds),
    requestedBy: "manual-api"
  });
  return c.json(result, result.ok ? 200 : 500);
});

export async function scheduled(
  _event: ScheduledController,
  env: Env,
  ctx: ExecutionContext
): Promise<void> {
  ctx.waitUntil(
    runMrrjSync(env, {
      mode: "scheduled",
      date: yesterdaySgt(),
      full: false,
      dryRun: false
    }).then((result) => {
      console.log("[mrrj-sync]", result.status, result.runId, {
        totalRecords: result.totalRecords,
        insertedRecords: result.insertedRecords,
        updatedRecords: result.updatedRecords,
        unchangedRecords: result.unchangedRecords,
        skippedRecords: result.skippedRecords,
        error: result.error
      });
    })
  );
}

(app as unknown as { scheduled: typeof scheduled }).scheduled = scheduled;

export default app;
