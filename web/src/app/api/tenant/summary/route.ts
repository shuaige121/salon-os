/**
 * DEMO-ONLY `/api/tenant/summary` —— 仅在 DEMO_MODE 下生效。
 *
 * 真实生产里 /api/tenant/summary 由独立的 API worker 提供（见
 * api/src/lean/routes.ts:822，读【新表】entities/stores，目前基本为空）。
 * 本路由只给「无 worker 的 node `next start` demo」用：直查 D1 'sg' 的
 * 【旧表】org_stores / org_entities，让侧栏页脚和 StorePicker 显示真实
 * （已脱敏）数据。非 DEMO_MODE 一律 404，不影响真实部署。
 *
 * 返回结构与 lean routes.ts 的 /api/tenant/summary 完全一致，也对齐
 * web/src/lib/api/tenant.ts 的 `TenantSummary`：
 *   { tenantId: string, tenantName: string, storeCount: number,
 *     stores: { id: string, name: string }[] }
 *
 * 口径说明：
 *  - 与 lean 一致，storeCount / stores 只统计 status='active' 的门店，
 *    按 display_name ASC, id ASC 排序（旧表共 16 行，11 active + 5 closed，
 *    所以这里 storeCount=11，非 0）。
 *  - tenantId 用常量 'dan_hana_group'（数据 tenant_id），tenantName 用展示名
 *    "Dan Hana Group"（旧表 org_entities 是按法人实体拆分的多条记录，没有
 *    单一“集团”名，故用常量集团名，避免误取某个子实体的 legal_name）。
 *  - stores.name 取 org_stores.display_name（与 lean 的 `display_name AS name`
 *    对齐）。该接口不返回任何 phone/email 字段，无需脱敏。
 *
 * 只读：仅 SELECT。
 */
import { NextResponse } from 'next/server';
import { anon } from '@/lib/demo-anon';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const TENANT_ID = 'dan_hana_group';
const TENANT_NAME = 'Dan Hana Group';

interface StoreRow {
  id: string;
  name: string;
}

interface TenantSummaryStore {
  id: string;
  name: string;
}

interface TenantSummary {
  tenantId: string;
  tenantName: string;
  storeCount: number;
  stores: TenantSummaryStore[];
}

/** 安全空结果：缺凭据或查询失败时返回，结构与正常返回完全一致。 */
function emptySummary(): TenantSummary {
  return {
    tenantId: TENANT_ID,
    tenantName: TENANT_NAME,
    storeCount: 0,
    stores: [],
  };
}

/** D1 REST API 单条 SELECT，返回 rows（失败时返回空数组，不抛出）。 */
async function d1Query<T>(sql: string, params: unknown[] = []): Promise<T[]> {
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
      },
    );
    const j = (await r.json()) as {
      result?: Array<{ results?: T[] }>;
    };
    return j?.result?.[0]?.results ?? [];
  } catch {
    return [];
  }
}

export async function GET(): Promise<NextResponse> {
  if (process.env.DEMO_MODE !== '1') {
    return NextResponse.json({ ok: false, error: 'NOT_FOUND' }, { status: 404 });
  }

  // 缺任意一项凭据 → 安全空结果（不抛未捕获异常）。
  if (!process.env.CF_D1_TOKEN || !process.env.CF_ACCOUNT_ID || !process.env.D1_DATABASE_ID) {
    return NextResponse.json(emptySummary());
  }

  // 旧表 org_stores：status='active' 的门店，display_name 作为展示名。
  const stores = await d1Query<StoreRow>(
    "SELECT id, display_name AS name FROM org_stores WHERE status = 'active' ORDER BY display_name ASC, id ASC",
  );

  const cleaned: TenantSummaryStore[] = stores.map((s) => ({
    id: String(s.id),
    name: String(s.name),
  }));

  const summary: TenantSummary = {
    tenantId: TENANT_ID,
    tenantName: TENANT_NAME,
    storeCount: cleaned.length,
    stores: cleaned,
  };

  return NextResponse.json(anon(summary));
}
