'use client';

/**
 * Thin client for the self-hosted backend (Hono on leonardpc, behind the
 * Cloudflare Tunnel). Used by "live/demo" mode; screens fall back to fixtures
 * when no JWT is present so the static sample experience still works.
 */
export const API_BASE = 'https://salon-api.leonardchow.work';
const JWT_KEY = 'salon-os.jwt';

export function getJwt(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(JWT_KEY);
  } catch {
    return null;
  }
}

export function setJwt(token: string) {
  try {
    window.localStorage.setItem(JWT_KEY, token);
  } catch {
    /* ignore */
  }
}

export function clearJwt() {
  try {
    window.localStorage.removeItem(JWT_KEY);
  } catch {
    /* ignore */
  }
}

/** True when we have a backend session → screens should use live data. */
export function isLiveMode(): boolean {
  return !!getJwt();
}

export async function apiFetch<T = unknown>(
  path: string,
  opts: RequestInit = {}
): Promise<T> {
  const jwt = getJwt();
  const res = await fetch(API_BASE + path, {
    ...opts,
    headers: {
      'Content-Type': 'application/json',
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      ...(opts.headers || {})
    }
  });
  const body = (await res.json().catch(() => null)) as T & { ok?: boolean; error?: string };
  if (!res.ok || (body && body.ok === false)) {
    throw new Error((body && body.error) || `API ${res.status}`);
  }
  return body;
}

/** SWR fetcher bound to apiFetch. */
export const swrApi = <T = unknown>(path: string) => apiFetch<T>(path);
