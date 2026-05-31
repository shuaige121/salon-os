/**
 * DEMO-ONLY 脱敏数据代理 —— 仅 DEMO_MODE 生效。
 *
 * 作用:把 demo 前端对 /api/* 的请求,在服务端用真实 owner 会话转发到生产
 * api(api.salonosg.com),拿到真实数据后把「电话/邮箱」字段替换成随机值再
 * 返回。这样 demo 页面显示真实(已脱敏)的茂日数据,而不泄露真实客户的手机号
 * /邮箱。全程服务端到服务端,无浏览器跨域问题。
 *
 * 注意:
 *   - 仅 GET 代理(demo 只读)。非 GET 直接 405,避免误改生产数据。
 *   - /api/auth/me 与 /api/demo-login 由各自的专用 handler 处理(更具体的路由
 *     优先),不会进这个 catch-all。
 *   - owner 会话在模块内缓存,401 时自动重新登录。
 *   - 非 DEMO_MODE 一律 404。
 */
import { NextResponse, type NextRequest } from 'next/server';
import { anon } from '@/lib/demo-anon';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UPSTREAM = 'https://api.salonosg.com';
const DEMO_LOGIN = 'owner';
const DEMO_PASSWORD = process.env.DEMO_UPSTREAM_PASSWORD || 'Salon-OS-Demo-2026';

let cachedCookie: string | null = null;

/** 用 owner/000000 登录生产 api,缓存其 Set-Cookie(salon_os_session)。 */
async function ensureSession(force = false): Promise<string | null> {
  if (cachedCookie && !force) return cachedCookie;
  const res = await fetch(`${UPSTREAM}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://salonosg.com' },
    body: JSON.stringify({ login_name: DEMO_LOGIN, password: DEMO_PASSWORD }),
  });
  const setCookie = res.headers.get('set-cookie');
  if (setCookie) {
    const m = setCookie.match(/salon_os_session=[^;]+/);
    cachedCookie = m ? m[0] : null;
  }
  return cachedCookie;
}

/** 递归把对象里的电话/邮箱字段替换成随机值(保留其余真实数据)。 */
function scrub(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(scrub);
  if (node && typeof node === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
      const key = k.toLowerCase();
      if (/phone|mobile|tel|msisdn/.test(key) && key !== 'phone_hash') {
        // 用 sub 段长度生成稳定但随机化的新加坡号码
        out[k] = v == null ? v : '+65' + String(80000000 + (hashStr(String(v)) % 19999999));
      } else if (key === 'phone_hash') {
        out[k] = null;
      } else if (/email/.test(key)) {
        out[k] = v == null ? v : `demo${hashStr(String(v)) % 100000}@example.com`;
      } else {
        out[k] = scrub(v);
      }
    }
    return out;
  }
  return node;
}

/** 简单确定性 hash,使同一原值映射到同一随机值(列表翻页一致)。 */
function hashStr(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  if (process.env.DEMO_MODE !== '1') {
    return NextResponse.json({ ok: false, error: 'NOT_FOUND' }, { status: 404 });
  }
  const { path } = await ctx.params;
  const sub = (path || []).join('/');
  const search = new URL(req.url).search;
  const target = `${UPSTREAM}/api/${sub}${search}`;

  const doFetch = async (cookie: string | null) =>
    fetch(target, {
      method: 'GET',
      headers: {
        ...(cookie ? { Cookie: cookie } : {}),
        Origin: 'https://salonosg.com',
        Accept: 'application/json',
        // 转发 store 选择(boss 可看全部,默认不限)
        ...(req.headers.get('x-store-id') ? { 'x-store-id': req.headers.get('x-store-id')! } : {}),
      },
    });

  try {
    let cookie = await ensureSession();
    let upstream = await doFetch(cookie);
    if (upstream.status === 401) {
      cookie = await ensureSession(true);
      upstream = await doFetch(cookie);
    }
    const ct = upstream.headers.get('content-type') || '';
    if (!ct.includes('application/json')) {
      // 非 JSON 原样透传(脱敏只针对 JSON)
      const body = await upstream.text();
      return new NextResponse(body, { status: upstream.status, headers: { 'content-type': ct } });
    }
    const data = await upstream.json();
    return NextResponse.json(anon(data), { status: upstream.status });
  } catch (e) {
    return NextResponse.json({ ok: false, error: 'DEMO_PROXY_FAILED', detail: String(e).slice(0, 120) }, { status: 502 });
  }
}

export async function POST() {
  return NextResponse.json({ ok: false, error: 'DEMO_READ_ONLY' }, { status: 405 });
}
