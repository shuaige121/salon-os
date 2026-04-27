/**
 * Public read-only API Worker (salon-api).
 *
 * All requests require `Authorization: Bearer ${API_KEY}`.
 * Endpoints:
 *   GET /stats                         overview counts (for dashboard)
 *   GET /members?limit&cursor          paged members
 *   GET /orders?store_id&from&to&limit&cursor  paged orders with filters
 *   GET /stores                        all stores
 *   GET /employees                     all employees
 *   GET /scrape/recent                 last 50 scrape_log rows
 *   GET /health                        liveness
 */

interface Env {
  DB: D1Database;
  CACHE: KVNamespace;
  API_KEY: string;
}

const ALLOWED_ORIGINS = new Set([
  "https://mrrj.leonardchow.work",
  "https://salon-os.leonardchow.work",
  "https://salon.leonardchow.work",
]);

function cors(origin: string | null): Record<string, string> {
  const ok = origin && (ALLOWED_ORIGINS.has(origin) || /\.leonardchow\.work$/.test(new URL(origin).hostname));
  return {
    "Access-Control-Allow-Origin": ok ? origin! : "https://mrrj.leonardchow.work",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Max-Age": "86400",
  };
}

function json(data: unknown, init?: ResponseInit, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(data), {
    ...init,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...(extraHeaders ?? {}),
      ...(init?.headers ?? {}),
    },
  });
}

function requireAuth(req: Request, env: Env): Response | null {
  const header = req.headers.get("Authorization") ?? "";
  const token = header.replace(/^Bearer\s+/i, "");
  if (!env.API_KEY) {
    return json({ error: "server misconfigured: API_KEY not set" }, { status: 500 });
  }
  if (token !== env.API_KEY) {
    return json({ error: "unauthorized" }, { status: 401 });
  }
  return null;
}

function clampLimit(raw: string | null, def = 50, max = 500): number {
  const n = Number.parseInt(raw ?? "", 10);
  if (!Number.isFinite(n) || n <= 0) return def;
  return Math.min(n, max);
}

export default {
  async fetch(req: Request, env: Env, _ctx: ExecutionContext): Promise<Response> {
    const origin = req.headers.get("Origin");
    const corsHeaders = cors(origin);

    if (req.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    const url = new URL(req.url);

    if (url.pathname === "/health") {
      return json({ ok: true, ts: new Date().toISOString() }, undefined, corsHeaders);
    }

    const deny = requireAuth(req, env);
    if (deny) return new Response(deny.body, { status: deny.status, headers: { ...corsHeaders, ...Object.fromEntries(deny.headers) } });

    if (req.method !== "GET") {
      return json({ error: "method not allowed" }, { status: 405, headers: corsHeaders });
    }

    try {
      switch (url.pathname) {
        case "/stats": {
          const { results: [row] } = await env.DB
            .prepare(
              `SELECT
                 (SELECT COUNT(*) FROM members)   AS total_members,
                 (SELECT COUNT(*) FROM orders)    AS total_orders,
                 (SELECT COUNT(*) FROM stores)    AS total_stores,
                 (SELECT COUNT(*) FROM employees) AS total_employees,
                 (SELECT COALESCE(SUM(balance_cents),0) FROM members) AS total_balance_cents,
                 (SELECT MAX(finished_at) FROM scrape_log WHERE status='ok') AS last_ok_at,
                 (SELECT COUNT(*) FROM scrape_log WHERE status='failed'
                                                   AND created_at > datetime('now','-24 hours')) AS failed_last_24h`,
            )
            .all();
          return json(row, undefined, corsHeaders);
        }

        case "/stores": {
          const { results } = await env.DB.prepare(
            `SELECT id, name, address, phone, top_payment, active_days, updated_at
               FROM stores ORDER BY id`,
          ).all();
          return json({ data: results }, undefined, corsHeaders);
        }

        case "/employees": {
          const { results } = await env.DB.prepare(
            `SELECT id, name, mobile, role, nationality, home_store_id,
                    monthly_base_cents, commission_rate_bp, has_salary, status, updated_at
               FROM employees ORDER BY id`,
          ).all();
          return json({ data: results }, undefined, corsHeaders);
        }

        case "/members": {
          const limit = clampLimit(url.searchParams.get("limit"));
          const cursor = url.searchParams.get("cursor");
          const { results } = await env.DB
            .prepare(
              cursor
                ? `SELECT id, name, mobile_hash, home_store_id, balance_cents,
                          consume_count, last_visit, rfm_bucket
                     FROM members WHERE id > ? ORDER BY id LIMIT ?`
                : `SELECT id, name, mobile_hash, home_store_id, balance_cents,
                          consume_count, last_visit, rfm_bucket
                     FROM members ORDER BY id LIMIT ?`,
            )
            .bind(...(cursor ? [cursor, limit] : [limit]))
            .all();
          const last = results[results.length - 1] as { id?: string } | undefined;
          return json(
            {
              data: results,
              nextCursor: results.length === limit ? last?.id ?? null : null,
            },
            undefined,
            corsHeaders,
          );
        }

        case "/orders": {
          const limit = clampLimit(url.searchParams.get("limit"), 100, 1000);
          const cursor = url.searchParams.get("cursor");
          const storeId = url.searchParams.get("store_id");
          const from = url.searchParams.get("from"); // YYYY-MM-DD
          const to = url.searchParams.get("to");     // YYYY-MM-DD
          const clauses: string[] = [];
          const binds: (string | number)[] = [];
          if (storeId) { clauses.push("store_id = ?"); binds.push(storeId); }
          if (from)    { clauses.push("create_time >= ?"); binds.push(from); }
          if (to)      { clauses.push("create_time <= ?"); binds.push(to + " 23:59:59"); }
          if (cursor)  { clauses.push("order_sn > ?"); binds.push(cursor); }
          const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
          binds.push(limit);
          const { results } = await env.DB
            .prepare(
              `SELECT order_sn, type, store_id, member_id, employee_id, amount_cents,
                      payment_method, is_refund, create_time
                 FROM orders ${where} ORDER BY order_sn LIMIT ?`,
            )
            .bind(...binds)
            .all();
          const last = results[results.length - 1] as { order_sn?: string } | undefined;
          return json(
            {
              data: results,
              nextCursor: results.length === limit ? last?.order_sn ?? null : null,
            },
            undefined,
            corsHeaders,
          );
        }

        case "/scrape/recent": {
          const { results } = await env.DB.prepare(
            `SELECT run_id, endpoint, store_id, target_date, status, record_count,
                    bytes_written, r2_key, error, started_at, finished_at
               FROM scrape_log ORDER BY id DESC LIMIT 50`,
          ).all();
          return json({ data: results }, undefined, corsHeaders);
        }

        default:
          return json({ error: "not found" }, { status: 404, headers: corsHeaders });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return json({ error: "internal", detail: msg.slice(0, 500) }, { status: 500, headers: corsHeaders });
    }
  },
};
