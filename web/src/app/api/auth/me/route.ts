/**
 * DEMO-ONLY `/api/auth/me` —— 仅在 DEMO_MODE 下生效。
 *
 * 真实生产里 /api/auth/me 由独立的 API worker (api.salonosg.com) 提供；本路由
 * 只是给「无后端的 fixture demo」用：从 salon_os_session cookie 里的 JWT 解析出
 * 当前会话并以真实 API 同样的结构返回，使 useSession() 在客户端正确显示为已登录
 * （顶栏名字、角色 UI）。非 DEMO_MODE 一律 404，不影响真实部署。
 */
import { NextResponse, type NextRequest } from 'next/server';
import { jwtVerify } from 'jose';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SESSION_COOKIE = 'salon_os_session';

export async function GET(req: NextRequest) {
  if (process.env.DEMO_MODE !== '1') {
    return NextResponse.json({ ok: false, error: 'NOT_FOUND' }, { status: 404 });
  }
  const secret = process.env.JWT_SECRET;
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  if (!secret || !token) {
    return NextResponse.json({ ok: false, error: 'UNAUTHENTICATED' }, { status: 401 });
  }
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(secret), {
      algorithms: ['HS256'],
    });
    return NextResponse.json({
      ok: true,
      session: {
        userId: String(payload.sub ?? 'usr_demo_boss'),
        role: String((payload as { role?: unknown }).role ?? 'boss'),
        name: String((payload as { name?: unknown }).name ?? 'Demo'),
        login_name: String((payload as { login_name?: unknown }).login_name ?? 'demo'),
        storeId:
          typeof (payload as { storeId?: unknown }).storeId === 'string'
            ? ((payload as { storeId: string }).storeId)
            : null,
        entityIds: Array.isArray((payload as { entityIds?: unknown }).entityIds)
          ? ((payload as { entityIds: string[] }).entityIds)
          : [],
      },
    });
  } catch {
    return NextResponse.json({ ok: false, error: 'INVALID_TOKEN' }, { status: 401 });
  }
}
