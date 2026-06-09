/**
 * Salon OS · Auth mock for C1 foundation.
 *
 * Real JWT + WebAuthn flow lands in Phase 3 (backend C8). Until then, we
 * store a plain session object in `localStorage` and expose a tiny API for
 * login/logout/read. The middleware redirect rule uses the same cookie so
 * SSR and client reconcile.
 *
 * SECURITY: This is a mock. Do NOT add it to any real login form that
 * accepts PII — C8 will replace it wholesale.
 */
'use client';

import type { Locale, Role, Session } from '@salon-os/shared';
import { SESSION_COOKIE } from './session-cookie';
import { apiFetch, setJwt, clearJwt } from '@/lib/api';

const STORAGE_KEY = 'salon-os.session';
export { SESSION_COOKIE };

/** Seeded session so the dashboard renders something meaningful pre-backend. */
const DEFAULT_SESSION: Session = {
  userId: 'usr_demo_boss',
  role: 'boss',
  storeId: 'store_dan_hana_ion',
  entityIds: ['ent_new_gen_101', 'ent_dan_hana_001'],
  lang: 'zh-CN'
};

function safeStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function writeCookie(value: string) {
  if (typeof document === 'undefined') return;
  // 7 day session. middleware reads the same cookie; SameSite=Lax is fine for
  // first-party nav redirects.
  const maxAge = 60 * 60 * 24 * 7;
  document.cookie = `${SESSION_COOKIE}=${encodeURIComponent(value)}; path=/; max-age=${maxAge}; samesite=lax`;
}

function clearCookie() {
  if (typeof document === 'undefined') return;
  document.cookie = `${SESSION_COOKIE}=; path=/; max-age=0; samesite=lax`;
}

export function getSession(): Session | null {
  const storage = safeStorage();
  if (!storage) return null;
  const raw = storage.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Session;
  } catch {
    return null;
  }
}

export function setSession(session: Session) {
  const storage = safeStorage();
  if (!storage) return;
  storage.setItem(STORAGE_KEY, JSON.stringify(session));
  writeCookie('1');
}

export function clearSession() {
  const storage = safeStorage();
  storage?.removeItem(STORAGE_KEY);
  clearCookie();
  clearJwt();
}

/**
 * Public demo login — no credentials. Hits the self-hosted backend's /auth/demo,
 * stores the real JWT (for live API calls) AND sets the mock session cookie so
 * the middleware gate + role-based UI work. Anyone can use it.
 */
export async function demoLogin(role: Role = 'boss'): Promise<Session> {
  const res = await apiFetch<{ token: string; role: Role; name: string }>('/auth/demo', {
    method: 'POST',
    body: JSON.stringify({ role })
  });
  setJwt(res.token);
  const session: Session = { ...DEFAULT_SESSION, userId: 'usr_demo', role: res.role };
  setSession(session);
  return session;
}

/**
 * Mock login — accepts any mobile/password. Role is inferred from a pattern
 * on the mobile field so QA can test RBAC branches from the UI:
 *   9001****  → boss
 *   9002****  → finance
 *   9003****  → manager
 *   (other)   → staff
 */
export function mockLogin(input: {
  mobile: string;
  password: string;
  locale?: Locale;
}): Session {
  const role: Role = input.mobile.startsWith('9001')
    ? 'boss'
    : input.mobile.startsWith('9002')
      ? 'finance'
      : input.mobile.startsWith('9003')
        ? 'manager'
        : 'staff';
  const session: Session = {
    ...DEFAULT_SESSION,
    userId: `usr_${role}_${input.mobile.slice(-4)}`,
    role,
    lang: input.locale ?? DEFAULT_SESSION.lang
  };
  setSession(session);
  return session;
}

export { DEFAULT_SESSION };
