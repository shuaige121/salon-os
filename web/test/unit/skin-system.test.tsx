// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// React 19 requires `IS_REACT_ACT_ENVIRONMENT = true` before `act(...)` calls.
// Setting it on globalThis is the canonical way outside of @testing-library.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

/**
 * Wave A · Skin system unit tests.
 *
 * We intentionally exercise the pure helpers (`resolveSkin`, `isKnownSkinId`,
 * `listSkins`, cookie + localStorage I/O in `provider.tsx`) plus the
 * server-side `getServerSkinId()` with a mocked `next/headers` rather than
 * rendering the React provider — `@testing-library/react` isn't installed
 * in this package yet and the contract forbids us from adding deps beyond
 * what Wave A needs.
 *
 * Coverage:
 *   (a) Default skin loaded when cookie absent          → test 1 + 2
 *   (b) Cookie-set skin applied server-side             → test 3 + 4
 *   (c) Switching skin updates localStorage + cookie    → test 5 + 6
 *   (d) Unknown skin id falls back to default           → test 7 + 8
 *   Plus: registry integrity, stylesheet emission shape.
 */

// Hoisted mock for next/headers — we swap the `cookies()` return value per-test
// via the `__setSkinCookie` helper below. `cookies()` is awaited in the module
// under test so it must be async.
const { mockCookies, __setSkinCookie } = vi.hoisted(() => {
  const state: { value: string | null } = { value: null };
  return {
    __setSkinCookie: (v: string | null) => {
      state.value = v;
    },
    mockCookies: vi.fn(async () => ({
      get: (name: string) => {
        if (name === 'salon_os_skin' && state.value !== null) {
          return { name, value: state.value };
        }
        return undefined;
      }
    }))
  };
});

vi.mock('next/headers', () => ({
  cookies: mockCookies
}));

// Import AFTER the mock is registered.
import { DEFAULT_SKIN_ID, SKINS, isKnownSkinId, listSkins, resolveSkin } from '@/lib/themes/registry';
import { defaultSkin } from '@/lib/themes/default';
import { getServerSkinId } from '@/lib/themes/server';
import {
  SKIN_COOKIE_NAME,
  SKIN_COOKIE_MAX_AGE,
  SKIN_STORAGE_KEY
} from '@/lib/themes/provider-constants';

beforeEach(() => {
  __setSkinCookie(null);
  // Fresh DOM state per test.
  document.documentElement.removeAttribute('data-skin');
  // Clear document.cookie (jsdom cookies are per-document).
  document.cookie
    .split(';')
    .map((c) => c.trim().split('=')[0])
    .filter(Boolean)
    .forEach((k) => {
      document.cookie = `${k}=; Max-Age=0; Path=/`;
    });
  window.localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Skin registry', () => {
  it('(registry) exposes the default skin under DEFAULT_SKIN_ID', () => {
    expect(DEFAULT_SKIN_ID).toBe('default');
    expect(SKINS[DEFAULT_SKIN_ID]).toBeDefined();
    expect(SKINS[DEFAULT_SKIN_ID]?.id).toBe('default');
    // `default.ts` is the canonical source — registry must reference it.
    expect(SKINS[DEFAULT_SKIN_ID]).toBe(defaultSkin);
  });

  it('(registry) defaultSkin has every required CSS token declared', () => {
    const required = [
      '--color-bg',
      '--color-bg-muted',
      '--color-surface',
      '--color-surface-raised',
      '--color-border',
      '--color-text',
      '--color-text-muted',
      '--color-brand',
      '--color-brand-fg',
      '--color-accent',
      '--color-success',
      '--color-warning',
      '--color-danger',
      '--font-sans',
      '--font-mono',
      '--font-display',
      '--radius-sm',
      '--radius-md',
      '--radius-lg',
      '--radius-xl',
      '--shadow-sm',
      '--shadow-md',
      '--shadow-lg'
    ] as const;
    for (const key of required) {
      expect(defaultSkin.tokens[key], `default skin missing ${key}`).toBeTruthy();
    }
  });

  it('(registry) listSkins puts the default skin first', () => {
    const ordered = listSkins();
    expect(ordered[0]?.id).toBe(DEFAULT_SKIN_ID);
  });

  it('(registry) isKnownSkinId true for registered, false for garbage', () => {
    expect(isKnownSkinId('default')).toBe(true);
    expect(isKnownSkinId('never-shipped')).toBe(false);
    expect(isKnownSkinId(null)).toBe(false);
    expect(isKnownSkinId(undefined)).toBe(false);
    expect(isKnownSkinId('')).toBe(false);
  });
});

describe('Skin system · (a) default skin when cookie absent', () => {
  it('test 1 — getServerSkinId returns DEFAULT_SKIN_ID when no cookie present', async () => {
    __setSkinCookie(null);
    const id = await getServerSkinId();
    expect(id).toBe(DEFAULT_SKIN_ID);
  });

  it('test 2 — resolveSkin(null) yields the default skin object', () => {
    expect(resolveSkin(null).id).toBe(DEFAULT_SKIN_ID);
    expect(resolveSkin(undefined).id).toBe(DEFAULT_SKIN_ID);
  });
});

describe('Skin system · (b) cookie-set skin applied server-side', () => {
  it('test 3 — getServerSkinId echoes a registered cookie value', async () => {
    // Simulate a registered non-default skin by temporarily injecting into SKINS.
    // Wave B agents ship real skins; we just need to prove the pipeline works.
    const tempId = 'test-temp-skin';
    SKINS[tempId] = {
      ...defaultSkin,
      id: tempId,
      displayName: { zh: '测试', en: 'Test' }
    };
    try {
      __setSkinCookie(tempId);
      const id = await getServerSkinId();
      expect(id).toBe(tempId);
    } finally {
      delete SKINS[tempId];
    }
  });

  it('test 4 — resolveSkin(registeredId) returns the matching Skin object for server-side paint', () => {
    // With just the default skin registered, the "server-side path" is simply
    // default → default; we verify the shape used by `<html data-skin>`.
    const skin = resolveSkin(DEFAULT_SKIN_ID);
    expect(skin.id).toBe(DEFAULT_SKIN_ID);
    expect(skin.preview.primary).toBeTruthy();
    expect(skin.tokens['--color-brand']).toBeTruthy();
  });
});

describe('Skin system · (c) switching skin updates storage + cookie + DOM', () => {
  it('test 5 — writing to storage + cookie uses the documented key names', () => {
    // These constants are the contract Wave B designers and QA both rely on.
    expect(SKIN_STORAGE_KEY).toBe('salon_os.skin');
    expect(SKIN_COOKIE_NAME).toBe('salon_os_skin');
    expect(SKIN_COOKIE_MAX_AGE).toBe(60 * 60 * 24 * 365);
  });

  it('test 6 — SkinProvider setSkin persists to localStorage AND cookie AND DOM', async () => {
    // Minimal React runtime exercise: mount <SkinProvider>, call setSkin via
    // a consumer, verify the three side-effects. Uses react-dom/client's
    // `createRoot` rather than RTL so we don't add a new dep.
    const { SkinProvider, useSkin } = await import('@/lib/themes/provider');
    const React = await import('react');
    const ReactDOMClient = await import('react-dom/client');
    const createRoot = ReactDOMClient.createRoot;
    type Root = ReturnType<typeof createRoot>;
    const { act } = await import('react');

    // Register a temporary secondary skin so "switch away from default" is meaningful.
    const tempId = 'test-switch-skin';
    SKINS[tempId] = {
      ...defaultSkin,
      id: tempId,
      displayName: { zh: '切换', en: 'Switch' }
    };

    let capturedSet: ((id: string) => void) | null = null;
    function Consumer() {
      const { setSkin } = useSkin();
      capturedSet = setSkin;
      return null;
    }

    const container = document.createElement('div');
    document.body.appendChild(container);
    let root: Root | null = null;

    try {
      await act(async () => {
        root = createRoot(container);
        root.render(
          React.createElement(SkinProvider, {
            initialSkinId: null,
            children: React.createElement(Consumer)
          })
        );
      });

      expect(capturedSet, 'setSkin was captured from the provider').toBeTypeOf('function');

      await act(async () => {
        capturedSet!(tempId);
      });

      // (c.1) localStorage written
      expect(window.localStorage.getItem(SKIN_STORAGE_KEY)).toBe(tempId);
      // (c.2) cookie written
      expect(document.cookie).toContain(`${SKIN_COOKIE_NAME}=${tempId}`);
      // (c.3) data-skin on <html>
      expect(document.documentElement.dataset.skin).toBe(tempId);
    } finally {
      if (root) {
        await act(async () => {
          root!.unmount();
        });
      }
      container.remove();
      delete SKINS[tempId];
    }
  });
});

describe('Skin system · (d) unknown skin id falls back to default', () => {
  it('test 7 — resolveSkin("ghost") returns default skin without throwing', () => {
    const skin = resolveSkin('ghost-skin-never-shipped');
    expect(skin.id).toBe(DEFAULT_SKIN_ID);
  });

  it('test 8 — getServerSkinId with an unknown cookie value returns DEFAULT_SKIN_ID', async () => {
    __setSkinCookie('ghost-skin-never-shipped');
    const id = await getServerSkinId();
    expect(id).toBe(DEFAULT_SKIN_ID);
  });

  it('test 8b — SkinProvider setSkin(unknown) falls back to default in DOM + storage', async () => {
    const { SkinProvider, useSkin } = await import('@/lib/themes/provider');
    const React = await import('react');
    const ReactDOMClient = await import('react-dom/client');
    const createRoot = ReactDOMClient.createRoot;
    type Root = ReturnType<typeof createRoot>;
    const { act } = await import('react');

    let capturedSet: ((id: string) => void) | null = null;
    function Consumer() {
      const { setSkin } = useSkin();
      capturedSet = setSkin;
      return null;
    }

    const container = document.createElement('div');
    document.body.appendChild(container);
    let root: Root | null = null;

    try {
      await act(async () => {
        root = createRoot(container);
        root.render(
          React.createElement(SkinProvider, {
            initialSkinId: null,
            children: React.createElement(Consumer)
          })
        );
      });

      await act(async () => {
        capturedSet!('ghost-skin');
      });

      expect(window.localStorage.getItem(SKIN_STORAGE_KEY)).toBe(DEFAULT_SKIN_ID);
      expect(document.documentElement.dataset.skin).toBe(DEFAULT_SKIN_ID);
    } finally {
      if (root) {
        await act(async () => {
          root!.unmount();
        });
      }
      container.remove();
    }
  });
});
