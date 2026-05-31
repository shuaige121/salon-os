/**
 * DEMO-ONLY 一键登录路由 · 不参与生产。
 *
 * 背景：C8 之后 middleware 用真实 HS256 JWT 校验会话 cookie（见
 * `src/middleware.ts` + `src/lib/auth/verify-jwt.ts`），旧的 client-side
 * mock 登录写的哑 cookie 已无法通过校验。为在本地/隧道做"所有功能可点"的
 * 演示，这里用 `JWT_SECRET`（来自 .env.local，仅 demo）签发一个合法 JWT 并
 * 写入 `salon_os_session` cookie，然后按角色跳到对应首页。
 *
 * 安全护栏：APP_ENV / NODE_ENV 为 production 时直接 404，绝不在生产生效。
 * 该文件可随时删除以撤销 demo 入口；不应提交/部署到生产。
 *
 * 用法：
 *   /api/demo-login                 → 以 boss 进入（默认）
 *   /api/demo-login?role=finance    → 财务
 *   /api/demo-login?role=manager    → 店长
 *   /api/demo-login?role=staff      → 员工
 *   /api/demo-login?role=boss&locale=en → 英文界面
 */
import { NextResponse, type NextRequest } from 'next/server';
import { SignJWT } from 'jose';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// 与 src/lib/auth/session-cookie.ts 保持一致（内联以避免别名解析风险）。
const SESSION_COOKIE = 'salon_os_session';

const ROLE_LANDING: Record<string, string> = {
  boss: 'dashboard',
  finance: 'reports',
  manager: 'dashboard',
  staff: 'cashier',
};

export async function GET(req: NextRequest) {
  // 护栏：仅在 demo 模式或非生产环境提供一键登录。
  // CF 托管的 demo worker 用 wrangler var DEMO_MODE=1 显式开启；真实生产部署
  // （不设 DEMO_MODE）下，生产构建一律返回 404，绝不暴露一键登录。
  const demoMode = process.env.DEMO_MODE === '1';
  const isProd =
    process.env.APP_ENV === 'production' || process.env.NODE_ENV === 'production';
  if (!demoMode && isProd) {
    return new NextResponse('Not found', { status: 404 });
  }

  const secret = process.env.JWT_SECRET;
  if (!secret) {
    return new NextResponse(
      'JWT_SECRET 未配置（在 web/.env.local 设置后重启 dev server）',
      { status: 500 }
    );
  }

  const url = new URL(req.url);
  const roleRaw = (url.searchParams.get('role') || 'boss').toLowerCase();
  const role = ROLE_LANDING[roleRaw] ? roleRaw : 'boss';
  const locale = url.searchParams.get('locale') === 'en' ? 'en' : 'zh-CN';
  const landing = ROLE_LANDING[role];

  const now = Math.floor(Date.now() / 1000);
  const token = await new SignJWT({
    role,
    lean_role: role === 'boss' ? 'owner' : role,
    name: `Demo ${role}`,
    login_name: `demo_${role}`,
    storeId: null,
    storeIds: [],
    entityIds: [],
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(`usr_demo_${role}`)
    .setIssuedAt(now)
    .setExpirationTime('12h')
    .sign(new TextEncoder().encode(secret));

  // 用「相对」Location，让浏览器按当前请求 URL（公网隧道域名）解析跳转，
  // 避免 cloudflared 把 Host 改写成 localhost:3000 后 Next 拼出 localhost 跳转地址。
  const res = new NextResponse(null, {
    status: 307,
    headers: { Location: `/${locale}/${landing}` },
  });
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: url.protocol === 'https:',
    path: '/',
    maxAge: 60 * 60 * 12,
  });
  return res;
}
