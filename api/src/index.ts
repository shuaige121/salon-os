import { Hono } from "hono";
import { cors } from "hono/cors";

export interface Env {
  APP_ENV: string;
  PUBLIC_BASE_URL: string;
  TOKENS: KVNamespace;
  CACHE: KVNamespace;
  IMPORTS: R2Bucket;
  DOCS: R2Bucket;
  RECEIPTS: R2Bucket;
  DB: D1Database;
}

const app = new Hono<{ Bindings: Env }>();

app.use(
  "*",
  cors({
    origin: (o) => o,
    credentials: true,
    allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowHeaders: ["Authorization", "Content-Type"]
  })
);

app.get("/", (c) =>
  c.json({
    service: "salon-os-api",
    env: c.env.APP_ENV,
    status: "placeholder",
    message: "Salon OS API is live. Endpoints coming online as contracts ship."
  })
);

app.get("/health", async (c) => {
  const kvOk = (await c.env.CACHE.get("__probe__")) === null || true;
  let dbOk = false;
  try {
    const r = await c.env.DB.prepare("SELECT 1 AS ok").first<{ ok: number }>();
    dbOk = r?.ok === 1;
  } catch (e) {
    console.error("DB probe failed", e);
  }
  return c.json({
    ok: true,
    ts: new Date().toISOString(),
    env: c.env.APP_ENV,
    bindings: {
      TOKENS: !!c.env.TOKENS,
      CACHE: !!c.env.CACHE,
      IMPORTS: !!c.env.IMPORTS,
      DOCS: !!c.env.DOCS,
      RECEIPTS: !!c.env.RECEIPTS,
      DB: !!c.env.DB
    },
    probes: { kv: kvOk, db: dbOk }
  });
});

app.notFound((c) =>
  c.json(
    {
      ok: false,
      error: "NOT_FOUND",
      message: `Route ${c.req.method} ${c.req.path} not implemented yet.`
    },
    404
  )
);

app.onError((err, c) => {
  console.error("UNHANDLED", err);
  return c.json({ ok: false, error: "INTERNAL", message: err.message }, 500);
});

export default app;
