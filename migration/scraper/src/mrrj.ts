/**
 * MRRJ (茂日软件 Pro) API client · 2026-04-22 实际抓包校准版
 *
 * Auth flow (已验证):
 *   1. POST https://www.mrrjvip.com/mrkj-auth-center/auth/loginApiV2/loginByPassWord
 *      body (x-www-form-urlencoded):
 *        mobile=<account · 可含空格>
 *        password=<md5 of password>
 *        remember=true
 *        password_save=<明文 · 茂日 "记住密码" 回显用>
 *        hiddenDialog=true
 *      response JSON: {
 *        code:"0", isSuccess:true,
 *        data: { userId, token(JWT HS512), storeAndEnterpriseList: [{id, topEnterpriseId, ...}] }
 *      }
 *
 *   2. 后续业务请求带:
 *        authorization: <JWT raw · 无 "Bearer ">
 *        api-store-id: <topEnterpriseId>
 *        store-id:     <topEnterpriseId>
 *        api-userid:   <userId>
 *        inner-app-id: 10
 *        inner-client-id: 1
 *        platform: 1
 *        version: 0.0.1
 *        versionhash: e603ffa8
 *        local-time: <ISO+08:00>
 *        isadmin: (空)
 *
 * Business URL: https://www.mrrjvip.com/mrkj-store-app/storeApp/<path>
 *
 * Response envelope (统一): { code:"0", isSuccess:true, message, data, traceId }
 * code != "0" 或 isSuccess=false → 业务错, throw
 */

import type { Env, Endpoint, MrrjAuth, MrrjPage } from "./types";
import { md5 } from "./md5";

// ═══════════════════════════════════════════════════════════════
// 常量
// ═══════════════════════════════════════════════════════════════
const HOST = "https://www.mrrjvip.com";
const AUTH_PATH = "/mrkj-auth-center/auth/loginApiV2/loginByPassWord";
const API_PREFIX = "/mrkj-store-app/storeApp";

const JWT_KV_KEY = "jwt:current";
const JWT_TTL_MS = 2 * 60 * 60 * 1000;  // 2h · JWT 实际有效期未知, 保守刷

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 " +
  "(KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";

// 默认业务 header 集合 (所有 /mrkj-store-app/ 请求必带)
const VERSION = "0.0.1";
const VERSION_HASH = "e603ffa8";
const INNER_APP_ID_BUSINESS = "10";   // 登录时是 "1", 业务是 "10"
const INNER_APP_ID_LOGIN = "1";
const VERSION_LOGIN = "1.0.0";

function sgtIsoTime(): string {
  // 2026-04-22T18:47:51+08:00 格式
  const d = new Date();
  const sgt = new Date(d.getTime() + 8 * 3600 * 1000);
  const iso = sgt.toISOString();
  return iso.replace("Z", "+08:00");
}

// 12 个 endpoint → 对应真实 mrrjvip API path (不带 prefix · fetchEndpoint 自动加)
// 这些是基于 bundle 里 556 条 /storeApp/* 和 joe dashboard 需求的合理映射.
// TODO(validate): 抓会员/订单 menu 的 XHR 校正. 先按 bundle 命名推断.
const ENDPOINT_PATH: Record<Endpoint, string> = {
  members:     "/customerRecord/page",
  orders:      "/consumeBillExport",
  stores:      "/store/getChainStoreInfo",   // ⭐ 返 17 家全量 (getMyStoreList 只返 2 条可切换)
  employees:   "/employee/page",
  payments:    "/moneyMealExport",
  refunds:     "/salesReturnBillExport",
  commissions: "/commissionConfig/detail",
  vouchers:    "/coupon/getCouponsList",
  stocks:      "/inventory/query",
  attendance:  "/employeeFingerprint/attendanceLog/pageList",
  salaries:    "/employee/settleSalary",
  products:    "/productExport",
};

// 非分页 endpoint — 响应是 data: [...] 直接数组, 一次拉完, 不发 pageNum/pageSize 参数
const NON_PAGINATED: Set<Endpoint> = new Set([
  "stores",      // getChainStoreInfo 返全量 array
  "commissions", // configDetail 返 single object
  "stocks",      // inventory/query 返 array (待验证)
]);

// 这些 endpoint 是 POST (对应 /page 的列表接口, mrrjvip 习惯 POST 分页)
const POST_ENDPOINTS = new Set<Endpoint>([
  "members",
  "employees",
  "attendance",
  "vouchers",
  "stocks",
]);

// ═══════════════════════════════════════════════════════════════
// Login
// ═══════════════════════════════════════════════════════════════
export async function login(env: Env): Promise<MrrjAuth> {
  const body = new URLSearchParams({
    mobile: env.MRRJ_MOBILE,
    password: md5(env.MRRJ_PASSWORD),
    remember: "true",
    password_save: env.MRRJ_PASSWORD,
    hiddenDialog: "true",
  }).toString();

  const res = await fetch(`${HOST}${AUTH_PATH}`, {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded;charset=UTF-8",
      "user-agent": UA,
      "accept": "*/*",
      "inner-client-id": "1",
      "inner-app-id": INNER_APP_ID_LOGIN,
      "platform": "1",
      "version": VERSION_LOGIN,
      "versionhash": "null",
      "isadmin": "",
      "local-time": sgtIsoTime(),
      "referer": `${HOST}/login`,
      "origin": HOST,
    },
    body,
  });

  const text = await res.text();
  if (!res.ok) {
    throw new Error(`mrrj login http ${res.status}: ${text.slice(0, 300)}`);
  }

  let data: {
    code?: string;
    isSuccess?: boolean;
    message?: string;
    data?: {
      userId?: string;
      token?: string;
      storeAndEnterpriseList?: Array<{ id?: string; topEnterpriseId?: string }>;
    };
  };
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`mrrj login parse fail: ${text.slice(0, 300)}`);
  }

  if (data.code !== "0" || !data.isSuccess || !data.data) {
    throw new Error(
      `mrrj login fail: code=${data.code} msg=${data.message ?? ""} body=${text.slice(0, 300)}`,
    );
  }

  const { userId, token, storeAndEnterpriseList } = data.data;
  if (!userId || !token || !storeAndEnterpriseList?.length) {
    throw new Error(`mrrj login missing fields: ${text.slice(0, 300)}`);
  }

  const first = storeAndEnterpriseList[0];
  const topEnterpriseId = first.topEnterpriseId ?? first.id ?? "";
  const storeId = first.id ?? "";
  if (!topEnterpriseId || !storeId) {
    throw new Error(`mrrj login missing enterprise ids: ${JSON.stringify(first)}`);
  }

  return {
    jwt: token,
    userId,
    topEnterpriseId,
    storeId,
    expiresAt: Date.now() + JWT_TTL_MS,
  };
}

// ═══════════════════════════════════════════════════════════════
// Get/cache auth (KV)
// ═══════════════════════════════════════════════════════════════
export async function getAuth(env: Env): Promise<MrrjAuth> {
  const cached = (await env.TOKENS.get(JWT_KV_KEY, "json")) as MrrjAuth | null;
  if (cached && cached.expiresAt > Date.now() + 60_000) {
    return cached;
  }
  const fresh = await login(env);
  const ttlSec = Math.max(60, Math.floor((fresh.expiresAt - Date.now()) / 1000));
  await env.TOKENS.put(JWT_KV_KEY, JSON.stringify(fresh), { expirationTtl: ttlSec });
  return fresh;
}

// Auth-aware fetch · 401/403 → 强制 re-login 一次再重试
async function authedFetch(
  env: Env,
  auth: MrrjAuth,
  path: string,
  init: RequestInit,
  recursed = false,
): Promise<{ res: Response; auth: MrrjAuth; body: string }> {
  const url = `${HOST}${API_PREFIX}${path}`;
  const headers = {
    "authorization": auth.jwt,       // 无 "Bearer " 前缀
    "api-store-id": auth.topEnterpriseId,
    "store-id": auth.topEnterpriseId,
    "api-userid": auth.userId,
    "inner-client-id": "1",
    "inner-app-id": INNER_APP_ID_BUSINESS,
    "platform": "1",
    "version": VERSION,
    "versionhash": VERSION_HASH,
    "isadmin": "",
    "local-time": sgtIsoTime(),
    "user-agent": UA,
    "accept": "*/*",
    ...(init.headers as Record<string, string> | undefined),
  };

  const res = await fetch(url, { ...init, headers });

  // 401 / 403 → JWT 失效, 重登一次
  if ((res.status === 401 || res.status === 403) && !recursed) {
    await env.TOKENS.delete(JWT_KV_KEY);
    const fresh = await login(env);
    const ttlSec = Math.max(60, Math.floor((fresh.expiresAt - Date.now()) / 1000));
    await env.TOKENS.put(JWT_KV_KEY, JSON.stringify(fresh), { expirationTtl: ttlSec });
    return authedFetch(env, fresh, path, init, true);
  }

  const body = await res.text();
  return { res, auth, body };
}

// ═══════════════════════════════════════════════════════════════
// 分页拉取
// ═══════════════════════════════════════════════════════════════
export interface FetchOptions {
  endpoint: Endpoint;
  storeId: string;        // mrrj 的具体 store id (非 topEnterpriseId)
  date: string;           // YYYY-MM-DD
  full?: boolean;
  pageSize?: number;
}

export async function* fetchEndpoint(
  env: Env,
  auth: MrrjAuth,
  opts: FetchOptions,
): AsyncGenerator<MrrjPage> {
  const pageSize = opts.pageSize ?? 100;
  const path = ENDPOINT_PATH[opts.endpoint];
  const isPost = POST_ENDPOINTS.has(opts.endpoint);
  const isPaginated = !NON_PAGINATED.has(opts.endpoint);

  let page = 1;
  let currentAuth = auth;

  while (true) {
    const params: Record<string, string> = {};
    if (isPaginated) {
      params.pageNum = String(page);
      params.pageSize = String(pageSize);
    }
    if (!opts.full && opts.date) {
      params.startDate = `${opts.date} 00:00:00`;
      params.endDate = `${opts.date} 23:59:59`;
    }
    if (opts.storeId) {
      params.storeId = opts.storeId;
    }

    let init: RequestInit;
    let finalPath = path;
    if (isPost) {
      init = {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded;charset=UTF-8" },
        body: new URLSearchParams(params).toString(),
      };
    } else {
      const qs = new URLSearchParams(params).toString();
      finalPath = qs ? `${path}?${qs}` : path;
      init = { method: "GET" };
    }

    const { res, auth: a2, body } = await authedFetch(env, currentAuth, finalPath, init);
    currentAuth = a2;

    if (!res.ok) {
      throw new Error(`mrrj ${opts.endpoint} http ${res.status}: ${body.slice(0, 300)}`);
    }

    let parsed: {
      code?: string;
      isSuccess?: boolean;
      message?: string;
      data?: unknown;
    };
    try {
      parsed = JSON.parse(body);
    } catch {
      throw new Error(`mrrj ${opts.endpoint} parse fail: ${body.slice(0, 300)}`);
    }

    if (parsed.code !== "0" || !parsed.isSuccess) {
      throw new Error(
        `mrrj ${opts.endpoint} biz err: code=${parsed.code} msg=${parsed.message ?? ""}`,
      );
    }

    // 解析 records — 支持 3 种 shape:
    //   data: [...]                     → array 直接返
    //   data: {records:[], total}       → 分页对象
    //   data: {object}                  → 单对象 (如 configDetail, oem/detail), 打成 1 条 records
    let records: Record<string, unknown>[] = [];
    let total = 0;
    const d = parsed.data;
    if (Array.isArray(d)) {
      records = d as Record<string, unknown>[];
      total = records.length;
    } else if (d && typeof d === "object") {
      const obj = d as {
        records?: unknown[];
        list?: unknown[];
        rows?: unknown[];
        total?: number | string;
        totalElements?: number;
      };
      const arr = (obj.records ?? obj.list ?? obj.rows) as Record<string, unknown>[] | undefined;
      if (arr) {
        records = arr;
        const totalRaw = obj.total ?? obj.totalElements ?? arr.length;
        total = typeof totalRaw === "string" ? parseInt(totalRaw, 10) : totalRaw;
      } else {
        // 单对象 endpoint (如 commissionConfig/detail) → 包成 1 条
        records = [d as Record<string, unknown>];
        total = 1;
      }
    }

    yield { records, total, page, pageSize };

    if (!isPaginated) break;
    if (records.length < pageSize || page * pageSize >= total) break;
    page += 1;
  }
}
