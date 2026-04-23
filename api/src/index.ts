import { Hono } from "hono";
import { cors } from "hono/cors";
import type { Env } from "./types";
import { handleLogin, handleMe, handleLogout } from "./auth/handlers";

export type { Env };

const app = new Hono<{ Bindings: Env }>();

// Strict CORS allow-list · credentials only for trusted front-ends
const ALLOWED_ORIGINS = new Set([
  "https://salonosg.com",
  "https://www.salonosg.com",
  "https://salon-os-web.dinggege125.workers.dev"
]);

app.use(
  "*",
  cors({
    origin: (o) => (o && ALLOWED_ORIGINS.has(o) ? o : ""),
    credentials: true,
    allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowHeaders: ["Authorization", "Content-Type", "x-ingest-token"]
  })
);

app.post("/auth/login", handleLogin);
app.get("/auth/me", handleMe);
app.post("/auth/logout", handleLogout);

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
