/**
 * DEMO-ONLY · GET /api/employees —— 直查【旧表】emp_employees 的脱敏列表。
 *
 * 背景:lean api 的 /api/employees 读的是【新表】(employees,基本空);demo 要
 * 让"员工"页显示真实(已脱敏)的茂日数据,所以这个更具体的路由直接走 D1 REST
 * 查【旧表】emp_employees(317 行),绕开会落到空表的 catch-all 代理。
 *
 * 返回结构与 lean 端 `api/src/legacy/routes/employees.ts::EmployeesResponse`
 * 以及前端 `web/src/hooks/use-employees.ts::EmployeesResponse` 完全一致:
 *   { total, page, limit, items: EmployeeRow[] }
 *   EmployeeRow = { id, code, name, phone, store_id, title, status,
 *                   hire_date, needs_review, source }
 *
 * 字段映射(旧表列 → 输出列,对齐 lean SQL 的 SELECT 别名):
 *   id            ← e.id
 *   code          ← e.legacy_id
 *   name          ← e.display_name
 *   phone         ← e.phone_e164         (脱敏:见 scrubPhone)
 *   store_id      ← e.home_store_id      (lean 用 COALESCE(role-scope, active
 *                                         assignment, home_store_id);旧数据里
 *                                         emp_store_assignments / sys_user_roles
 *                                         未导入,COALESCE 必然落到 home_store_id,
 *                                         故 demo 直接取 home_store_id,结构不变)
 *   title         ← e.post
 *   status        ← e.status
 *   hire_date     ← e.hire_date
 *   needs_review  ← e.needs_review (0|1)
 *   source        ← 派生:needs_review=1 → 'order_derived';否则 legacy_id 非空
 *                   → 'master';否则 null(与 lean 的 source 口径一致)
 *
 * 脱敏(硬要求):phone/phone_e164/mobile → '+65'+确定性 hash 的 8 位;
 * email → demoN@example.com;phone_hash → null。绝不返回真实手机号/邮箱。
 * 这里 emp_employees 本身没有 email/phone_hash 列,phone_e164 在旧数据里多为
 * NULL —— NULL 保持 NULL(不凭空造号),非空才脱敏。full_name/display_name 保留真实。
 *
 * 只读:仅发 SELECT。GET 实现;分页参数与 lean 一致(?page= & ?limit=,limit 上限 100)。
 */
import { NextResponse, type NextRequest } from 'next/server';
import { anon } from '@/lib/demo-anon';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** 输出行 —— 与 lean EmployeeRow 完全一致。 */
interface EmployeeRow {
  id: string;
  code: string | null;
  name: string;
  phone: string | null;
  store_id: string | null;
  title: string | null;
  status: string;
  hire_date: string | null;
  needs_review: 0 | 1;
  source: string | null;
}

interface EmployeesResponse {
  total: number;
  page: number;
  limit: number;
  items: EmployeeRow[];
}

/** D1 REST 一行的原始形状(SELECT 别名)。 */
interface RawRow {
  id: string;
  code: string | null;
  name: string | null;
  phone: string | null;
  store_id: string | null;
  title: string | null;
  status: string | null;
  hire_date: string | null;
  needs_review: number | null;
  legacy_id: string | null;
}

/** 确定性 hash:同一原值 → 同一随机值,保证列表翻页一致。 */
function hashStr(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

/** 手机号脱敏:NULL 保持 NULL(不造号);非空 → '+65'+确定性 8 位。 */
function scrubPhone(v: string | null): string | null {
  if (v == null || v === '') return null;
  return '+65' + String(80000000 + (hashStr(v) % 19999999));
}

/** 缺凭证时的安全空结果(对齐 EmployeesResponse,不抛异常)。 */
function emptyResponse(page: number, limit: number): EmployeesResponse {
  return { total: 0, page, limit, items: [] };
}

/** D1 REST 查询封装,只发 SELECT。 */
async function d1Query<T>(sql: string, params: unknown[]): Promise<T[]> {
  const accountId = process.env.CF_ACCOUNT_ID;
  const databaseId = process.env.D1_DATABASE_ID;
  const token = process.env.CF_D1_TOKEN;
  if (!accountId || !databaseId || !token) return [];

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
    result?: Array<{ results?: T[] }>;
  };
  return j?.result?.[0]?.results ?? [];
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  // 1) 仅 DEMO_MODE 生效。
  if (process.env.DEMO_MODE !== '1') {
    return NextResponse.json({ ok: false, error: 'NOT_FOUND' }, { status: 404 });
  }

  // 2) 分页 —— 与 lean 同口径:page 默认 1(<1 归 1),limit 默认 20、上限 100。
  const url = new URL(req.url);
  const rawPage = Number(url.searchParams.get('page') ?? '1');
  const page = !Number.isFinite(rawPage) || rawPage < 1 ? 1 : Math.floor(rawPage);
  const rawLimit = Number(url.searchParams.get('limit') ?? '20');
  const limit =
    !Number.isFinite(rawLimit) || rawLimit < 1
      ? 20
      : Math.min(100, Math.floor(rawLimit));
  const offset = (page - 1) * limit;

  // 可选过滤 —— 与 lean 一致:q(name/code/phone)、storeId、status、needsReview。
  const qRaw = (url.searchParams.get('q') ?? '').trim();
  const storeId = (url.searchParams.get('storeId') ?? '').trim();
  const status = (url.searchParams.get('status') ?? '').trim();
  const nrRaw = url.searchParams.get('needsReview');
  let needsReview: 0 | 1 | null = null;
  if (nrRaw === '1' || nrRaw === 'true') needsReview = 1;
  else if (nrRaw === '0' || nrRaw === 'false') needsReview = 0;

  // 3) 缺凭证 → 安全空结果(不抛异常)。
  if (
    !process.env.CF_ACCOUNT_ID ||
    !process.env.D1_DATABASE_ID ||
    !process.env.CF_D1_TOKEN
  ) {
    return NextResponse.json(emptyResponse(page, limit));
  }

  try {
    // WHERE 片段一次组装,count 与 list 共用,保持一致。
    const where: string[] = [];
    const bindings: unknown[] = [];

    if (qRaw) {
      const like = `%${qRaw}%`;
      const digits = qRaw.replace(/\D/g, '');
      // 注意:phone 是脱敏后才返回的,但搜索仍可命中真实库里的原始值
      // (phone_e164 旧数据多为 NULL,主要靠 display_name / legacy_id 命中)。
      where.push(
        '(e.display_name LIKE ? OR e.legacy_id LIKE ?' +
          (digits ? ' OR e.phone_e164 LIKE ?' : '') +
          ')'
      );
      bindings.push(like, like);
      if (digits) bindings.push(`%${digits}%`);
    }
    if (storeId) {
      // 旧数据无 assignment / role-scope 表,store 归属取 home_store_id。
      where.push('e.home_store_id = ?');
      bindings.push(storeId);
    }
    if (status) {
      where.push('e.status = ?');
      bindings.push(status);
    }
    if (needsReview !== null) {
      where.push('e.needs_review = ?');
      bindings.push(needsReview);
    }
    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

    // count —— 总数用于前端分页(全量口径,与 lean total 一致;不受"今天/本月"影响)。
    const countRows = await d1Query<{ total: number }>(
      `SELECT COUNT(*) AS total FROM emp_employees e ${whereSql}`,
      bindings
    );
    const total = Number(countRows[0]?.total ?? 0);

    // list —— 别名严格对齐 lean SELECT;store_id 取 home_store_id(见顶部注释)。
    const listSql = `
      SELECT
        e.id            AS id,
        e.legacy_id     AS code,
        e.display_name  AS name,
        e.phone_e164    AS phone,
        e.home_store_id AS store_id,
        e.post          AS title,
        e.status        AS status,
        e.hire_date     AS hire_date,
        e.needs_review  AS needs_review,
        e.legacy_id     AS legacy_id
      FROM emp_employees e
      ${whereSql}
      ORDER BY e.display_name ASC, e.id ASC
      LIMIT ? OFFSET ?
    `;
    const rows = await d1Query<RawRow>(listSql, [...bindings, limit, offset]);

    const items: EmployeeRow[] = rows.map((r) => {
      const needsReviewFlag: 0 | 1 = r.needs_review === 1 ? 1 : 0;
      // 派生 source —— 与 lean 口径一致。
      let source: string | null = null;
      if (needsReviewFlag === 1) source = 'order_derived';
      else if (r.legacy_id) source = 'master';
      return {
        id: r.id,
        code: r.code ?? null,
        name: r.name ?? '',
        phone: scrubPhone(r.phone), // 脱敏:NULL 保持 NULL,非空 → '+65'+8 位
        store_id: r.store_id ?? null,
        title: r.title ?? null,
        status: r.status ?? '',
        hire_date: r.hire_date ?? null,
        needs_review: needsReviewFlag,
        source,
      };
    });

    const body: EmployeesResponse = { total, page, limit, items };
    return NextResponse.json(anon(body));
  } catch {
    // 任何查询失败也返回安全空结果(不抛未捕获异常)。
    return NextResponse.json(emptyResponse(page, limit));
  }
}
