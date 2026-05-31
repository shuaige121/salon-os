/**
 * DEMO-ONLY · GET /api/orders —— 直查 D1 'sg' 旧表 txn_orders 的脱敏订单列表。
 *
 * 为什么存在:lean 新表 (orders) 基本为空,demo 页面"账单"列表加载不出来。
 * 这个 route 用 D1 REST API 直查旧表 txn_orders(300986 行真实茂日数据),
 * LEFT JOIN cst_customers 拿 customer_name,返回与生产 /api/orders 完全一致的
 * 结构,前端 useOrders / bills-client 无需任何改动即可渲染。
 *
 * 返回结构来源(权威): api/src/legacy/routes/orders.ts::OrdersResponse
 * + computeOrders()。本文件逐字镜像那段 SQL 与字段映射,所以 wire shape 一致:
 *   { total, page, limit, items: OrderRow[] }
 * 其中 OrderRow 与 web/src/hooks/use-orders.ts::OrderRow 完全对齐:
 *   id, legacy_id, order_number, business_date, transaction_at, customer_id,
 *   customer_name, store_id, kind, status,
 *   gross_cents, discount_cents, gst_cents, net_cents (均为 string), is_refund(0|1)
 * 注意:apiGet 直接 (await res.json()) as T —— 不解包 ok,所以顶层就是
 *   OrdersResponse,绝不能包成 { ok, orders }。
 *
 * 安全护栏:
 *   - 仅 DEMO_MODE=1 生效,否则 404。
 *   - 缺 CF_ACCOUNT_ID / D1_DATABASE_ID / CF_D1_TOKEN → 返回安全空结果
 *     ({ total:0, page, limit, items:[] }),绝不抛未捕获异常。
 *   - 只读:只发 SELECT(count + list)。
 *
 * 脱敏(req #4):本端点不返回 phone/phone_e164/mobile/email/phone_hash 字段
 *   (订单列表里本就没有),scrubRow 对这些字段做防御式处理但此处为 no-op;
 *   full_name (→ customer_name) 按要求保留真实值。
 */

import { NextResponse, type NextRequest } from 'next/server';
import { anon } from '@/lib/demo-anon';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// ──────────────────────────────────────────────────────────────────────────
// Wire types —— 与 web/src/hooks/use-orders.ts::OrderRow / OrdersResponse 一致。
// ──────────────────────────────────────────────────────────────────────────

interface OrderRow {
  id: string;
  legacy_id: string | null;
  order_number: string | null;
  business_date: string;
  transaction_at: string;
  customer_id: string | null;
  customer_name: string | null;
  store_id: string;
  kind: string;
  status: string;
  gross_cents: string;
  discount_cents: string;
  gst_cents: string;
  net_cents: string;
  is_refund: 0 | 1;
}

interface OrdersResponse {
  total: number;
  page: number;
  limit: number;
  items: OrderRow[];
}

// ──────────────────────────────────────────────────────────────────────────
// 脱敏 helpers (req #4) —— 列表端点无 phone/email,这里仅作防御。
// ──────────────────────────────────────────────────────────────────────────

/** 确定性 hash,使同一原值映射到同一随机值(翻页稳定)。 */
function hashStr(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

/** 脱敏单字段:phone/mobile→+65 随机8位;email→demoN@example.com;phone_hash→null。 */
function scrubField(key: string, value: unknown): unknown {
  const k = key.toLowerCase();
  if (k === 'phone_hash') return null;
  if (/phone|phone_e164|mobile/.test(k)) {
    // +65 开头的随机 8 位(确定性,翻页一致)。
    return value == null ? null : '+65' + String(10000000 + (hashStr(String(value)) % 90000000));
  }
  if (/email/.test(k)) {
    return value == null ? null : `demo${hashStr(String(value)) % 100000}@example.com`;
  }
  return value;
}

/** 对一行做脱敏(full_name / customer_name 保留真实)。 */
function scrubRow<T extends Record<string, unknown>>(row: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) out[k] = scrubField(k, v);
  return out as T;
}

// ──────────────────────────────────────────────────────────────────────────
// D1 REST 查询(只读)。
// ──────────────────────────────────────────────────────────────────────────

interface D1QueryResult {
  result?: Array<{ results?: Array<Record<string, unknown>> }>;
}

/** 发一条 SELECT 到 D1 REST API,返回 rows;失败/无配置时返回 null(由调用方兜底)。 */
async function d1Query(
  sql: string,
  params: unknown[]
): Promise<Array<Record<string, unknown>> | null> {
  const accountId = process.env.CF_ACCOUNT_ID;
  const databaseId = process.env.D1_DATABASE_ID;
  const token = process.env.CF_D1_TOKEN;
  if (!accountId || !databaseId || !token) return null;

  try {
    const r = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${accountId}/d1/database/${databaseId}/query`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ sql, params }),
      }
    );
    if (!r.ok) return null;
    const j = (await r.json()) as D1QueryResult;
    return j?.result?.[0]?.results ?? [];
  } catch {
    return null;
  }
}

// ──────────────────────────────────────────────────────────────────────────
// 参数归一化 —— 与 legacy computeOrders.normaliseFilters 对齐。
// ──────────────────────────────────────────────────────────────────────────

const STATUS_VALUES = new Set(['posted', 'void', 'refunded']);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function clampInt(raw: string | null, fallback: number, min: number, max?: number): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < min) return fallback;
  const v = Math.floor(n);
  return max != null ? Math.min(max, v) : v;
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  // req #2 —— 入口护栏。
  if (process.env.DEMO_MODE !== '1') {
    return NextResponse.json({ ok: false, error: 'NOT_FOUND' }, { status: 404 });
  }

  const url = new URL(req.url);
  const sp = url.searchParams;

  // 分页 + 过滤参数,与生产 /api/orders 对齐(page/limit/q/storeId/from/to/status/kind)。
  const page = clampInt(sp.get('page'), 1, 1);
  const limit = clampInt(sp.get('limit'), 20, 1, 100);
  const offset = (page - 1) * limit;

  const qRaw = (sp.get('q') ?? '').trim();
  const q = qRaw.length > 0 ? qRaw : null;

  const storeIdRaw = (sp.get('storeId') ?? '').trim();
  const storeId = storeIdRaw.length > 0 ? storeIdRaw : null;

  const fromRaw = (sp.get('from') ?? '').trim();
  const from = DATE_RE.test(fromRaw) ? fromRaw : null;
  const toRaw = (sp.get('to') ?? '').trim();
  const to = DATE_RE.test(toRaw) ? toRaw : null;

  const statusRaw = (sp.get('status') ?? '').trim();
  const status = statusRaw.length > 0 && STATUS_VALUES.has(statusRaw) ? statusRaw : null;

  const kindRaw = (sp.get('kind') ?? '').trim();
  const kind = kindRaw.length > 0 ? kindRaw : null;

  // 安全空结果工厂(req #3:缺配置/查询失败时用)。
  const empty: OrdersResponse = { total: 0, page, limit, items: [] };

  // ── 构造 WHERE(? 占位 + params 数组)—— 镜像 legacy computeOrders ──
  const where: string[] = [];
  const bindings: unknown[] = [];

  if (storeId) {
    where.push('o.store_id = ?');
    bindings.push(storeId);
  }
  if (from) {
    where.push('o.business_date >= ?');
    bindings.push(from);
  }
  if (to) {
    where.push('o.business_date <= ?');
    bindings.push(to);
  }
  if (status) {
    where.push('o.status = ?');
    bindings.push(status);
  }
  if (kind) {
    where.push('o.kind = ?');
    bindings.push(kind);
  }
  if (q) {
    where.push('(o.order_sn LIKE ? OR o.manual_no LIKE ? OR o.legacy_id LIKE ? OR c.full_name LIKE ?)');
    bindings.push(`${q}%`, `${q}%`, `${q}%`, `%${q}%`);
  }
  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

  // ── COUNT(同 JOIN + WHERE)──
  const countSql = `
    SELECT count(*) AS n
      FROM txn_orders o
      LEFT JOIN cst_customers c ON c.id = o.customer_id
    ${whereSql}
  `;
  const countRows = await d1Query(countSql, bindings);
  if (countRows === null) return NextResponse.json(empty); // req #3 安全兜底
  const total = Number((countRows[0]?.n as number | string | undefined) ?? 0) || 0;

  // ── LIST —— 字段映射逐字镜像 legacy computeOrders;
  //    任务口径"按 transaction_at DESC"已包含在 newest-first 排序里,
  //    business_date DESC 作为 SGT 日维度的主键、transaction_at DESC 为同日内时序、
  //    id ASC 为稳定 tie-break(翻页稳定)。 ──
  const listSql = `
    SELECT
      o.id                 AS id,
      o.legacy_id          AS legacy_id,
      COALESCE(o.order_sn, o.manual_no) AS order_number,
      o.business_date      AS business_date,
      o.transaction_at     AS transaction_at,
      o.customer_id        AS customer_id,
      c.full_name          AS customer_name,
      o.store_id           AS store_id,
      o.kind               AS kind,
      o.status             AS status,
      o.gross_cents        AS gross_cents,
      o.discount_cents     AS discount_cents,
      o.gst_cents          AS gst_cents,
      o.net_cents          AS net_cents,
      o.is_refund          AS is_refund
    FROM txn_orders o
    LEFT JOIN cst_customers c ON c.id = o.customer_id
    ${whereSql}
    ORDER BY o.business_date DESC, o.transaction_at DESC, o.id ASC
    LIMIT ? OFFSET ?
  `;
  const listRows = await d1Query(listSql, [...bindings, limit, offset]);
  if (listRows === null) return NextResponse.json(empty); // req #3 安全兜底

  const items: OrderRow[] = listRows.map((raw) => {
    // 先脱敏(此端点无 phone/email,实际 no-op),再做字段归一化。
    const r = scrubRow(raw);
    return {
      id: String(r.id ?? ''),
      legacy_id: (r.legacy_id as string | null) ?? null,
      order_number: (r.order_number as string | null) ?? null,
      business_date: (r.business_date as string | null) ?? '',
      transaction_at: String(r.transaction_at ?? ''),
      customer_id: (r.customer_id as string | null) ?? null,
      // full_name → customer_name 保留真实(req #4)。
      customer_name: (r.customer_name as string | null) ?? null,
      store_id: String(r.store_id ?? ''),
      kind: String(r.kind ?? ''),
      status: String(r.status ?? ''),
      gross_cents: String((r.gross_cents as number | string | null) ?? 0),
      discount_cents: String((r.discount_cents as number | string | null) ?? 0),
      gst_cents: String((r.gst_cents as number | string | null) ?? 0),
      net_cents: String((r.net_cents as number | string | null) ?? 0),
      is_refund: (Number(r.is_refund) === 1 ? 1 : 0) as 0 | 1,
    };
  });

  const body: OrdersResponse = { total, page, limit, items };
  return NextResponse.json(anon(body));
}

// 只读:非 GET 一律 405(防止误改生产数据)。
export function POST(): NextResponse {
  return NextResponse.json({ ok: false, error: 'DEMO_READ_ONLY' }, { status: 405 });
}
