// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient } from '@tanstack/react-query';
import {
  queryCurrentSession,
  SESSION_QUERY_KEY,
  SESSION_STALE_MS,
  DEFAULT_SESSION
} from '@/hooks/use-session';

/**
 * C8-A3 · `useSession` unit tests.
 *
 * We don't have @testing-library/react in this package yet (would be a scope
 * creep into C8-A3). So instead of rendering the hook, we:
 *
 *   1. Exercise the pure `queryCurrentSession` function (= the hook's
 *      `queryFn`) against a stubbed `fetch`. This covers:
 *       - valid /auth/me → normalized Session
 *       - 401 / ok:false   → null
 *       - network error    → null (caught by fetchMe's try/catch)
 *
 *   2. Drive a real `QueryClient` with the same query options the hook uses
 *      (`queryKey` + `staleTime` + `retry: 0`) via `prefetchQuery`. This
 *      gives us end-to-end confidence that the hook's config is internally
 *      consistent — no tests have to be rewritten when we add RTL later.
 *
 * The global `fetch` is stubbed per-test via `vi.stubGlobal`. `unstubAllGlobals`
 * in `afterEach` keeps tests independent.
 */

type FetchStub = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

function stubFetch(impl: FetchStub): void {
  vi.stubGlobal('fetch', vi.fn(impl));
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' }
  });
}

beforeEach(() => {
  // fresh jsdom globals per test
  vi.unstubAllGlobals();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('useSession / queryCurrentSession', () => {
  it('returns a normalized Session on a valid /auth/me response', async () => {
    stubFetch(async () =>
      jsonResponse({
        ok: true,
        session: {
          userId: 'usr_real_42',
          role: 'finance',
          name: 'Alice',
          login_name: 'alice',
          storeId: 'store_finance_hq',
          entityIds: ['ent_new_gen_101', 'ent_dan_hana_001']
        }
      })
    );

    const session = await queryCurrentSession();

    expect(session).not.toBeNull();
    expect(session!.userId).toBe('usr_real_42');
    expect(session!.role).toBe('finance');
    expect(session!.storeId).toBe('store_finance_hq');
    expect(session!.entityIds).toEqual(['ent_new_gen_101', 'ent_dan_hana_001']);
  });

  it('returns null when /auth/me responds 401 / {ok:false}', async () => {
    stubFetch(async () =>
      jsonResponse({ ok: false, error: 'NO_SESSION' }, 401)
    );

    const session = await queryCurrentSession();

    expect(session).toBeNull();
  });

  it('returns null when fetch rejects (network error)', async () => {
    stubFetch(async () => {
      throw new TypeError('Failed to fetch');
    });

    const session = await queryCurrentSession();

    // fetchMe() swallows errors into { ok: false, error: 'NETWORK' } so the
    // hook's queryFn resolves to null instead of rejecting. That's what lets
    // `isError` stay false + `session === null` mean "logged out" uniformly.
    expect(session).toBeNull();
  });

  it('coerces null storeId from a group-wide /auth/me response to empty string', async () => {
    stubFetch(async () =>
      jsonResponse({
        ok: true,
        session: {
          userId: 'usr_boss_01',
          role: 'boss',
          name: 'Joe',
          login_name: 'joe',
          storeId: null,
          entityIds: []
        }
      })
    );

    const session = await queryCurrentSession();

    expect(session).not.toBeNull();
    expect(session!.storeId).toBe('');
    expect(session!.role).toBe('boss');
  });

  it('exposes DEFAULT_SESSION for SSR / loading fallbacks', () => {
    // Regression guard: consumers in `use-role.ts` import this constant. If
    // the shape drifts, those consumers silently break.
    expect(DEFAULT_SESSION.role).toBe('boss');
    expect(DEFAULT_SESSION.userId).toBe('usr_demo_boss');
    expect(DEFAULT_SESSION.lang).toBe('zh-CN');
  });

  it('QueryClient.prefetchQuery caches the session under [auth, me] with no retries on error', async () => {
    let calls = 0;
    stubFetch(async () => {
      calls += 1;
      return jsonResponse({ ok: false, error: 'NO_SESSION' }, 401);
    });

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: 0 } }
    });

    await qc.prefetchQuery({
      queryKey: SESSION_QUERY_KEY,
      queryFn: queryCurrentSession,
      staleTime: SESSION_STALE_MS,
      retry: 0
    });

    // retry: 0 means exactly one fetch invocation.
    expect(calls).toBe(1);

    const cached = qc.getQueryData(SESSION_QUERY_KEY);
    // queryFn resolved with null — cached as null, NOT as an error.
    expect(cached).toBeNull();
  });
});
