/**
 * DEMO-ONLY `GET /api/members` —— 仅 DEMO_MODE 生效，直查 D1 旧表 cst_customers。
 *
 * 背景：lean api 的 /api/members（见 api/src/legacy/routes/members.ts）读的是
 * 旧表 cst_customers / txn_orders，但部署里 lean 路由读新表(空)。demo 服务器
 * 是 node 的 `next start`（非 worker），没有 D1 binding，所以这里用 D1 REST API
 * 直查旧表，并把返回结构对齐 legacy/routes/members.ts::MembersResponse，前端
 * use-members.ts::MembersResponse 才能解析。
 *
 * 返回结构（与 legacy/routes/members.ts 完全一致）：
 *   {
 *     total: number,
 *     page:  number,
 *     limit: number,
 *     items: Array<{
 *       id: string, name: string, phone: string|null, nric_masked: string|null,
 *       tier: string|null, join_date: string|null, last_visit_date: string|null,
 *       total_spent_cents: string   // bigint-as-string
 *     }>
 *   }
 *
 * 字段口径（对齐真实实现）：
 *   - name              ← cst_customers.full_name（保留真实）
 *   - phone             ← cst_customers.phone_e164（脱敏：见 scrubPhone）
 *   - join_date         ← cst_customers.joined_at
 *   - last_visit_date   ← cst_customers.last_visit_at
 *   - total_spent_cents ← SUM(txn_orders.net_cents) 过滤 is_refund=0 / status='posted'
 *                          / kind IN (consume,topup,open_card,package_sale,voucher)
 *   - nric_masked / tier 真实 schema 无对应列，固定 null（与真实实现一致）。
 *
 * 安全护栏：
 *   - 非 DEMO_MODE 一律 404。
 *   - 缺 CF_D1_TOKEN / CF_ACCOUNT_ID / D1_DATABASE_ID 时返回安全空结果
 *     { total:0, page, limit, items:[] }，不抛未捕获异常。
 *   - 只发 SELECT（list + count），只读。
 *   - 脱敏：phone → 确定性 hash 生成的 +65 8 位号码（翻页稳定）；绝不返回真实号码。
 *     email / phone_hash 本端点 wire 上没有该字段，故无需处理。
 */
import { NextResponse, type NextRequest } from 'next/server';
import { anon } from '@/lib/demo-anon';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Wire 行 —— total_spent_cents 是 bigint-as-string。 */
interface MemberRow {
  id: string;
  name: string;
  phone: string | null;
  nric_masked: string | null;
  tier: string | null;
  join_date: string | null;
  last_visit_date: string | null;
  total_spent_cents: string;
}

interface MembersResponse {
  total: number;
  page: number;
  limit: number;
  items: MemberRow[];
}

type D1Value = string | number | null;

/** D1 REST 查询；失败返回空 results（调用方据此走安全空结果）。 */
async function d1Query(
  sql: string,
  params: D1Value[]
): Promise<Record<string, D1Value>[]> {
  const accountId = process.env.CF_ACCOUNT_ID;
  const databaseId = process.env.D1_DATABASE_ID;
  const token = process.env.CF_D1_TOKEN;
  if (!accountId || !databaseId || !token) return [];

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
    const j = (await r.json()) as {
      result?: Array<{ results?: Record<string, D1Value>[] }>;
    };
    return j?.result?.[0]?.results ?? [];
  } catch {
    return [];
  }
}

/** 确定性 hash —— 同一原值映射同一随机值，保证列表翻页一致。 */
function hashStr(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

/**
 * 脱敏手机号 → +65 开头的随机 8 位（SG 手机号以 8/9 开头）。
 * 用确定性 hash，使翻页/重复出现的同一原号映射到同一假号。
 * 绝不返回真实手机号。
 */
function scrubPhone(raw: D1Value | undefined): string | null {
  if (raw == null || raw === '') return null;
  // 80000000..89999999 → 固定 8 位，落在 SG 手机号段。
  const eight = 80000000 + (hashStr(String(raw)) % 10000000);
  return `+65${eight}`;
}

function toInt(v: string | null, fallback: number): number {
  if (v == null) return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? Math.floor(n) : fallback;
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  if (process.env.DEMO_MODE !== '1') {
    return NextResponse.json({ ok: false, error: 'NOT_FOUND' }, { status: 404 });
  }

  const url = new URL(req.url);

  // 分页：1-based page，默认 page=1 / limit=20，limit 上限 100（对齐真实实现）。
  const page = Math.max(1, toInt(url.searchParams.get('page'), 1));
  const limit = Math.min(100, Math.max(1, toInt(url.searchParams.get('limit'), 20)));
  const offset = (page - 1) * limit;

  const qRaw = (url.searchParams.get('q') ?? '').trim();
  const q = qRaw.length > 0 ? qRaw : null;
  const qDigits = q ? q.replace(/\D/g, '') || null : null;

  const storeIdRaw = (url.searchParams.get('storeId') ?? '').trim();
  const storeId = storeIdRaw.length > 0 ? storeIdRaw : null;

  // WHERE 片段 + 绑定一次性组装，count 与 list 共用，保证一致。
  // status='active' 对齐真实实现，避免归档会员污染 total。
  const where: string[] = ["c.status = 'active'"];
  const bindings: D1Value[] = [];

  if (storeId) {
    where.push('c.home_store_id = ?');
    bindings.push(storeId);
  }

  if (q) {
    const orParts: string[] = [];
    orParts.push('c.full_name LIKE ?');
    bindings.push(`%${q}%`);
    orParts.push('c.id LIKE ?');
    bindings.push(`${q}%`);
    orParts.push('c.legacy_id LIKE ?');
    bindings.push(`${q}%`);
    if (qDigits) {
      orParts.push(
        "REPLACE(REPLACE(REPLACE(COALESCE(c.phone_e164, ''), '+', ''), ' ', ''), '-', '') LIKE ?"
      );
      bindings.push(`${qDigits}%`);
    }
    where.push(`(${orParts.join(' OR ')})`);
  }

  const whereSql = `WHERE ${where.join(' AND ')}`;

  // count —— 同 WHERE，无 LIMIT。
  const countRows = await d1Query(
    `SELECT count(*) AS n FROM cst_customers c ${whereSql}`,
    bindings
  );
  const total = toInt(
    countRows[0]?.n == null ? null : String(countRows[0].n),
    0
  );

  // list —— last_visit_at DESC NULLS LAST（SQLite DESC 把 NULL 排最后），id 兜底稳定翻页。
  // total_spent_cents 用相关子查询，使 LIMIT/OFFSET 仍然只 fan-out 到 page 大小。
  const listSql = `
    SELECT
      c.id            AS id,
      c.full_name     AS name,
      c.phone_e164    AS phone,
      c.joined_at     AS join_date,
      c.last_visit_at AS last_visit_date,
      COALESCE((
        SELECT SUM(o.net_cents)
          FROM txn_orders o
         WHERE o.customer_id = c.id
           AND o.is_refund = 0
           AND o.status = 'posted'
           AND o.kind IN ('consume', 'topup', 'open_card', 'package_sale', 'voucher')
      ), 0)           AS total_spent_cents
    FROM cst_customers c
    ${whereSql}
    ORDER BY c.last_visit_at DESC, c.id ASC
    LIMIT ? OFFSET ?
  `;

  const listRows = await d1Query(listSql, [...bindings, limit, offset]);

  const items: MemberRow[] = listRows.map((r) => ({
    id: String(r.id ?? ''),
    // full_name 保留真实（脱敏要求里 full_name 不脱敏）。
    name: r.name == null ? '' : String(r.name),
    phone: scrubPhone(r.phone),
    // 真实 schema 无 NRIC / tier 列，固定 null（对齐真实实现的 design note 4）。
    nric_masked: null,
    tier: null,
    join_date: r.join_date == null ? null : String(r.join_date),
    last_visit_date: r.last_visit_date == null ? null : String(r.last_visit_date),
    // bigint-as-string，与真实 wire 一致。
    total_spent_cents: String(r.total_spent_cents ?? 0),
  }));

  const body: MembersResponse = { total, page, limit, items };
  return NextResponse.json(anon(body));
}
