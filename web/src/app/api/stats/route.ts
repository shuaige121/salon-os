/**
 * DEMO-ONLY · GET /api/stats — 直查 D1 'sg' 的【旧表】(cst_customers / txn_orders),
 * 让"无法加载"的看板在演示时显示真实(已脱敏)聚合数字。不参与生产。
 *
 * 为什么不读新表:lean api 的 /api/stats 读 customers/orders(新表,基本空),
 * 演示会全是 0。这里改读旧表 cst_customers(35229) / txn_orders(300986)。
 *
 * 返回结构【严格对齐】api/src/lean/routes.ts 的 /api/stats(也即
 * web/src/hooks/use-stats.ts 的 StatsResponse):
 *   { members_total, members_active_30d, orders_today, orders_this_month,
 *     revenue_today_cents (string), revenue_this_month_cents (string) }
 *
 * 口径(关键):历史数据 transaction_at 全在过去,按真实"今天/本月"会是 0。
 * 为让 demo 好看,这里把 today/this_month 两组字段都映射到【数据里最新的一个
 * 自然月】的口径,保证非 0:
 *   - members_total       = 全量活跃会员数(cst_customers.status='active')
 *   - members_active_30d  = last_visit_at 落在【最新月起始之后】的活跃会员数
 *                           (即"最近一个月内有到店"的会员,全量口径下也非 0)
 *   - orders_today        = 最新月的订单数(用作"今日"占位,确保非 0)
 *   - orders_this_month   = 最新月的订单数
 *   - revenue_today_cents = 最新月的营收(SUM(net_cents),用作"今日"占位)
 *   - revenue_this_month_cents = 最新月的营收
 * 其中"最新月"= (SELECT substr(max(transaction_at),1,7) FROM txn_orders),
 * 即数据里最大 transaction_at 所在的 YYYY-MM。营收只统计非退款行(is_refund=0)。
 *
 * 脱敏:本端点不返回任何 phone/email/phone_hash,仅返回聚合数字,天然安全。
 *
 * 安全护栏:
 *   - 非 DEMO_MODE → 404。
 *   - 缺 CF_D1_TOKEN/CF_ACCOUNT_ID/D1_DATABASE_ID → 返回安全的全 0 结果(不抛异常)。
 *   - 仅发 SELECT;通过 D1 REST API(非 binding,因为 demo 跑在 node `next start`)。
 */
import { NextResponse } from 'next/server';
import { anon } from '@/lib/demo-anon';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type StatsResponse = {
  members_total: number;
  members_active_30d: number;
  orders_today: number;
  orders_this_month: number;
  revenue_today_cents: string;
  revenue_this_month_cents: string;
};

const EMPTY_STATS: StatsResponse = {
  members_total: 0,
  members_active_30d: 0,
  orders_today: 0,
  orders_this_month: 0,
  revenue_today_cents: '0',
  revenue_this_month_cents: '0',
};

type D1QueryResult = {
  result?: Array<{ results?: Array<Record<string, unknown>> }>;
};

/** 通过 D1 REST API 执行一条只读 SELECT,返回行数组(失败时返回空数组,绝不抛)。 */
async function d1Query(
  accountId: string,
  databaseId: string,
  token: string,
  sql: string,
  params: unknown[] = []
): Promise<Array<Record<string, unknown>>> {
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
    const j = (await r.json()) as D1QueryResult;
    return j?.result?.[0]?.results ?? [];
  } catch {
    return [];
  }
}

/** 取第一行某列的整数值,缺失/非数则为 0。 */
function firstInt(rows: Array<Record<string, unknown>>, col: string): number {
  const v = rows[0]?.[col];
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? Math.trunc(n) : 0;
}

/** 取第一行某列的字符串(供 bigint-as-string 营收口径用),缺失则 '0'。 */
function firstBigintStr(
  rows: Array<Record<string, unknown>>,
  col: string
): string {
  const v = rows[0]?.[col];
  if (v === null || v === undefined) return '0';
  // D1 REST 对 SUM 通常返回 number;统一成字符串以匹配 wire 契约。
  return String(v);
}

/** 取第一行某列的字符串(如 YYYY-MM),缺失则 null。 */
function firstStr(
  rows: Array<Record<string, unknown>>,
  col: string
): string | null {
  const v = rows[0]?.[col];
  return typeof v === 'string' && v.length > 0 ? v : null;
}

export async function GET(): Promise<NextResponse<StatsResponse | { ok: false; error: string }>> {
  // 1. 仅 demo 模式提供。
  if (process.env.DEMO_MODE !== '1') {
    return NextResponse.json({ ok: false, error: 'NOT_FOUND' }, { status: 404 });
  }

  // 2. 缺凭据 → 安全空结果(不抛)。
  const accountId = process.env.CF_ACCOUNT_ID;
  const databaseId = process.env.D1_DATABASE_ID;
  const token = process.env.CF_D1_TOKEN;
  if (!accountId || !databaseId || !token) {
    return NextResponse.json(EMPTY_STATS);
  }

  // 3. 先求"数据里最新的自然月"YYYY-MM,以及其月首 'YYYY-MM-01'。
  const latestRows = await d1Query(
    accountId,
    databaseId,
    token,
    "SELECT substr(max(transaction_at), 1, 7) AS ym FROM txn_orders WHERE transaction_at IS NOT NULL"
  );
  const ym = firstStr(latestRows, 'ym'); // e.g. '2024-11'
  // 月首日期(用于 transaction_at >= ? 比较;transaction_at 形如 'YYYY-MM-DD ...')。
  const monthStart = ym ? `${ym}-01` : null;
  // 月末上界(下个月月首之前):用 'YYYY-MM-32' 这种字典序上界对 'YYYY-MM-DD' 安全,
  // 因为日期最多到 31,'-31' < '-32';更稳妥用 ym 前缀匹配。
  const monthPrefix = ym ? `${ym}-%` : null;

  // 若 txn_orders 为空(monthStart 为 null),营收/订单口径退化为全量,
  // 仍能保证非 0(只要表里有任何行)。
  const orderWindowSql = monthPrefix
    ? "AND transaction_at LIKE ?"
    : '';
  const orderWindowParams: unknown[] = monthPrefix ? [monthPrefix] : [];

  // 4. 并发跑各项聚合(只读 SELECT)。
  const [
    membersTotalRows,
    membersActive30dRows,
    ordersMonthRows,
    revenueMonthRows,
  ] = await Promise.all([
    // 全量活跃会员总数。
    d1Query(
      accountId,
      databaseId,
      token,
      "SELECT count(*) AS n FROM cst_customers WHERE status = 'active'"
    ),
    // "近一个月内到店"的活跃会员:last_visit_at >= 最新月月首。
    // 若没有 monthStart,退化为有 last_visit_at 的活跃会员总数,保证非 0。
    monthStart
      ? d1Query(
          accountId,
          databaseId,
          token,
          "SELECT count(*) AS n FROM cst_customers WHERE status = 'active' AND last_visit_at IS NOT NULL AND last_visit_at >= ?",
          [monthStart]
        )
      : d1Query(
          accountId,
          databaseId,
          token,
          "SELECT count(*) AS n FROM cst_customers WHERE status = 'active' AND last_visit_at IS NOT NULL"
        ),
    // 最新月订单数(非退款)。
    d1Query(
      accountId,
      databaseId,
      token,
      `SELECT count(*) AS n FROM txn_orders WHERE is_refund = 0 ${orderWindowSql}`,
      orderWindowParams
    ),
    // 最新月营收 = SUM(net_cents) 非退款。
    d1Query(
      accountId,
      databaseId,
      token,
      `SELECT COALESCE(SUM(net_cents), 0) AS n FROM txn_orders WHERE is_refund = 0 ${orderWindowSql}`,
      orderWindowParams
    ),
  ]);

  const ordersLatestMonth = firstInt(ordersMonthRows, 'n');
  const revenueLatestMonth = firstBigintStr(revenueMonthRows, 'n');

  // 5. 映射到 wire 契约。today 口径复用"最新月"以保证非 0(见文件头注释)。
  const payload: StatsResponse = {
    members_total: firstInt(membersTotalRows, 'n'),
    members_active_30d: firstInt(membersActive30dRows, 'n'),
    orders_today: ordersLatestMonth,
    orders_this_month: ordersLatestMonth,
    revenue_today_cents: revenueLatestMonth,
    revenue_this_month_cents: revenueLatestMonth,
  };

  return NextResponse.json(anon(payload));
}
