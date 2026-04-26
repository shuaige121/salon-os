import type { Env } from "../types";
import { md5 } from "./md5";

export type MrrjEndpoint =
  | "stores"
  | "employees"
  | "members"
  | "orders"
  | "payments"
  | "refunds"
  | "attendance"
  | "products"
  | "services";

export const DEFAULT_MRRJ_ENDPOINTS: MrrjEndpoint[] = [
  "stores",
  "employees",
  "members",
  "orders",
  "payments",
  "refunds",
  "attendance",
  "products",
  "services"
];

type MrrjAuth = {
  jwt: string;
  userId: string;
  topEnterpriseId: string;
  storeId: string;
  expiresAt: number;
};

export type MrrjRecord = Record<string, unknown>;

export type MrrjPage = {
  records: MrrjRecord[];
  total: number;
  page: number;
  pageSize: number;
};

const HOST = "https://www.mrrjvip.com";
const AUTH_PATH = "/mrkj-auth-center/auth/loginApiV2/loginByPassWord";
const API_PREFIX = "/mrkj-store-app/storeApp";
const JWT_KV_KEY = "mrrj:jwt:current";
const JWT_TTL_MS = 2 * 60 * 60 * 1000;
const VERSION = "0.0.1";
const VERSION_HASH = "e603ffa8";
const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 " +
  "(KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";

const ENDPOINT_PATH: Record<MrrjEndpoint, string> = {
  stores: "/store/getChainStoreInfo",
  employees: "/employee/page",
  members: "/member/page",
  orders: "/export/consumeBillExport",
  payments: "/export/moneyMealExport",
  refunds: "/export/salesReturnBillExport",
  attendance: "/employeeFingerprint/attendanceLog/pageList",
  products: "/export/productExport",
  services: "/export/serveExport"
};

const POST_ENDPOINTS = new Set<MrrjEndpoint>(["employees", "members", "attendance"]);
const NON_PAGINATED = new Set<MrrjEndpoint>(["stores"]);

function sgtIsoTime(): string {
  const sgt = new Date(Date.now() + 8 * 3600 * 1000);
  return sgt.toISOString().replace("Z", "+08:00");
}

function requireSecret(env: Env, key: "MRRJ_MOBILE" | "MRRJ_PASSWORD"): string {
  const value = env[key];
  if (!value) throw new Error(`${key}_MISSING`);
  return value;
}

async function login(env: Env): Promise<MrrjAuth> {
  const password = requireSecret(env, "MRRJ_PASSWORD");
  const body = new URLSearchParams({
    mobile: requireSecret(env, "MRRJ_MOBILE"),
    password: md5(password),
    remember: "true",
    password_save: password,
    hiddenDialog: "true"
  }).toString();

  const res = await fetch(`${HOST}${AUTH_PATH}`, {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded;charset=UTF-8",
      "user-agent": UA,
      accept: "*/*",
      "inner-client-id": "1",
      "inner-app-id": "1",
      platform: "1",
      version: "1.0.0",
      versionhash: "null",
      isadmin: "",
      "local-time": sgtIsoTime(),
      referer: `${HOST}/login`,
      origin: HOST
    },
    body
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`MRRJ_LOGIN_HTTP_${res.status}`);

  const parsed = JSON.parse(text) as {
    code?: string;
    isSuccess?: boolean;
    message?: string;
    data?: {
      userId?: string;
      token?: string;
      storeAndEnterpriseList?: Array<{ id?: string; topEnterpriseId?: string }>;
    };
  };
  if (parsed.code !== "0" || !parsed.isSuccess || !parsed.data) {
    throw new Error(`MRRJ_LOGIN_FAILED:${parsed.code ?? ""}:${parsed.message ?? ""}`.slice(0, 200));
  }

  const firstStore = parsed.data.storeAndEnterpriseList?.[0];
  const topEnterpriseId = firstStore?.topEnterpriseId ?? firstStore?.id ?? "";
  const storeId = firstStore?.id ?? "";
  if (!parsed.data.userId || !parsed.data.token || !topEnterpriseId || !storeId) {
    throw new Error("MRRJ_LOGIN_MISSING_FIELDS");
  }
  return {
    jwt: parsed.data.token,
    userId: parsed.data.userId,
    topEnterpriseId,
    storeId,
    expiresAt: Date.now() + JWT_TTL_MS
  };
}

async function getAuth(env: Env): Promise<MrrjAuth> {
  const cached = (await env.TOKENS?.get?.(JWT_KV_KEY, "json")) as MrrjAuth | null;
  if (cached && cached.expiresAt > Date.now() + 60_000) return cached;
  const fresh = await login(env);
  const ttlSec = Math.max(60, Math.floor((fresh.expiresAt - Date.now()) / 1000));
  await env.TOKENS?.put?.(JWT_KV_KEY, JSON.stringify(fresh), { expirationTtl: ttlSec });
  return fresh;
}

async function authedFetch(
  env: Env,
  auth: MrrjAuth,
  path: string,
  init: RequestInit,
  retried = false
): Promise<{ body: string; auth: MrrjAuth; status: number }> {
  const headers = {
    authorization: auth.jwt,
    "api-store-id": auth.topEnterpriseId,
    "store-id": auth.topEnterpriseId,
    "api-userid": auth.userId,
    "inner-client-id": "1",
    "inner-app-id": "10",
    platform: "1",
    version: VERSION,
    versionhash: VERSION_HASH,
    isadmin: "",
    "local-time": sgtIsoTime(),
    "user-agent": UA,
    accept: "*/*",
    ...(init.headers as Record<string, string> | undefined)
  };
  const res = await fetch(`${HOST}${API_PREFIX}${path}`, { ...init, headers });
  if ((res.status === 401 || res.status === 403) && !retried) {
    await env.TOKENS?.delete?.(JWT_KV_KEY);
    const fresh = await login(env);
    const ttlSec = Math.max(60, Math.floor((fresh.expiresAt - Date.now()) / 1000));
    await env.TOKENS?.put?.(JWT_KV_KEY, JSON.stringify(fresh), { expirationTtl: ttlSec });
    return authedFetch(env, fresh, path, init, true);
  }
  return { body: await res.text(), auth, status: res.status };
}

function parseRecords(data: unknown): { records: MrrjRecord[]; total: number } {
  if (Array.isArray(data)) return { records: data as MrrjRecord[], total: data.length };
  if (!data || typeof data !== "object") return { records: [], total: 0 };
  const obj = data as {
    records?: unknown[];
    list?: unknown[];
    rows?: unknown[];
    total?: number | string;
    totalElements?: number;
  };
  const arr = (obj.records ?? obj.list ?? obj.rows) as MrrjRecord[] | undefined;
  if (!arr) return { records: [data as MrrjRecord], total: 1 };
  const rawTotal = obj.total ?? obj.totalElements ?? arr.length;
  const total = typeof rawTotal === "string" ? Number.parseInt(rawTotal, 10) : rawTotal;
  return { records: arr, total: Number.isFinite(total) ? total : arr.length };
}

export async function* fetchMrrjEndpoint(
  env: Env,
  opts: { endpoint: MrrjEndpoint; storeId?: string; date?: string; full?: boolean; pageSize?: number }
): AsyncGenerator<MrrjPage> {
  const pageSize = opts.pageSize ?? 100;
  const isPost = POST_ENDPOINTS.has(opts.endpoint);
  const isPaginated = !NON_PAGINATED.has(opts.endpoint);
  let auth = await getAuth(env);
  let page = 1;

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
    if (opts.storeId) params.storeId = opts.storeId;

    let path = ENDPOINT_PATH[opts.endpoint];
    const init: RequestInit = isPost
      ? {
          method: "POST",
          headers: { "content-type": "application/x-www-form-urlencoded;charset=UTF-8" },
          body: new URLSearchParams(params).toString()
        }
      : { method: "GET" };
    if (!isPost) {
      const qs = new URLSearchParams(params).toString();
      if (qs) path = `${path}?${qs}`;
    }

    const out = await authedFetch(env, auth, path, init);
    auth = out.auth;
    if (out.status < 200 || out.status >= 300) throw new Error(`MRRJ_${opts.endpoint}_HTTP_${out.status}`);

    const parsed = JSON.parse(out.body) as {
      code?: string;
      isSuccess?: boolean;
      message?: string;
      data?: unknown;
    };
    if (parsed.code !== "0" || !parsed.isSuccess) {
      throw new Error(`MRRJ_${opts.endpoint}_FAILED:${parsed.code ?? ""}:${parsed.message ?? ""}`.slice(0, 200));
    }

    const { records, total } = parseRecords(parsed.data);
    yield { records, total, page, pageSize };
    if (!isPaginated || records.length < pageSize || page * pageSize >= total) break;
    page += 1;
  }
}

export function parseMrrjEndpoints(raw: string | undefined): MrrjEndpoint[] {
  if (!raw) return DEFAULT_MRRJ_ENDPOINTS;
  const allowed = new Set(DEFAULT_MRRJ_ENDPOINTS);
  return raw
    .split(",")
    .map((v) => v.trim())
    .filter((v): v is MrrjEndpoint => allowed.has(v as MrrjEndpoint));
}
