'use client';

import type { Locale, Role, Session } from '@salon-os/shared';
import { SESSION_COOKIE } from './session-cookie';

const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? 'https://api.salonosg.com';

const STORAGE_SESSION = 'salon-os.session';
const STORAGE_TOKEN = 'salon-os.token';

type LoginArgs = {
  login_name: string;
  password: string;
  locale: Locale;
};

type LoginOk = {
  ok: true;
  session: Session;
  name: string;
  loginName: string;
  token: string;
};

type LoginErr = {
  ok: false;
  code: string;
  message: string;
};

type ApiResponse =
  | {
      ok: true;
      session: {
        userId: string;
        role: string;
        name: string;
        login_name: string;
      };
      token: string;
    }
  | { ok: false; error: string };

const ERROR_COPY: Record<string, { zh: string; en: string }> = {
  BAD_INPUT: { zh: '请输入账号和密码', en: 'Please enter account and password' },
  INVALID_CREDENTIALS: { zh: '账号或密码错误', en: 'Invalid account or password' },
  ACCOUNT_LOCKED: { zh: '账号已锁定 · 联系管理员', en: 'Account locked — contact admin' },
  PASSWORD_NOT_SET: { zh: '密码尚未设置 · 联系管理员', en: 'Password not set — contact admin' },
  SERVER_NOT_CONFIGURED: { zh: '服务器未就绪', en: 'Server not configured' }
};

const DEFAULT_ERROR = { zh: '登录失败 · 请稍后再试', en: 'Login failed. Try again.' };

function normalizeRole(raw: string): Role {
  const allow = new Set<Role>(['boss', 'finance', 'manager', 'staff', 'customer']);
  return allow.has(raw as Role) ? (raw as Role) : 'staff';
}

function writeSessionCookie(value: string) {
  if (typeof document === 'undefined') return;
  const maxAge = 60 * 60 * 24 * 7;
  // Middleware only needs presence; value is a marker. SameSite=Lax is fine
  // for first-party navigation. Secure only in production (skipped on http).
  const secure = location.protocol === 'https:' ? '; secure' : '';
  document.cookie = `${SESSION_COOKIE}=${encodeURIComponent(value)}; path=/; max-age=${maxAge}; samesite=lax${secure}`;
}

export async function apiLogin(args: LoginArgs): Promise<LoginOk | LoginErr> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ login_name: args.login_name, password: args.password })
    });
  } catch {
    return { ok: false, code: 'NETWORK', message: args.locale === 'en' ? 'Network error' : '网络错误' };
  }

  let data: ApiResponse;
  try {
    data = (await res.json()) as ApiResponse;
  } catch {
    return { ok: false, code: 'BAD_RESPONSE', message: args.locale === 'en' ? DEFAULT_ERROR.en : DEFAULT_ERROR.zh };
  }

  if (!data.ok) {
    const copy = ERROR_COPY[data.error] ?? DEFAULT_ERROR;
    return {
      ok: false,
      code: data.error,
      message: args.locale === 'en' ? copy.en : copy.zh
    };
  }

  const role = normalizeRole(data.session.role);
  const session: Session = {
    userId: data.session.userId,
    role,
    storeId: '',
    entityIds: [],
    lang: args.locale
  };

  try {
    localStorage.setItem(STORAGE_SESSION, JSON.stringify(session));
    localStorage.setItem(STORAGE_TOKEN, data.token);
  } catch {
    /* ignore storage failure (incognito with quota etc.) */
  }
  writeSessionCookie('1');

  return {
    ok: true,
    session,
    name: data.session.name,
    loginName: data.session.login_name,
    token: data.token
  };
}

export function apiLogout() {
  try {
    localStorage.removeItem(STORAGE_SESSION);
    localStorage.removeItem(STORAGE_TOKEN);
  } catch {
    /* ignore */
  }
  if (typeof document !== 'undefined') {
    document.cookie = `${SESSION_COOKIE}=; path=/; max-age=0; samesite=lax`;
  }
  // Fire-and-forget backend clear (Set-Cookie clears the .salonosg.com cookie)
  void fetch(`${API_BASE}/auth/logout`, { method: 'POST', credentials: 'include' }).catch(() => {});
}

export function getStoredSession(): Session | null {
  try {
    const raw = localStorage.getItem(STORAGE_SESSION);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(STORAGE_TOKEN);
  } catch {
    return null;
  }
}
