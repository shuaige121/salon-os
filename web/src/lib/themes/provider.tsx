'use client';

/**
 * Salon OS · Skin provider (Wave A foundation).
 *
 * React context owning the active skin id. Responsibilities:
 *
 *   1. Resolve initial skin from (in order):
 *        a. `initialSkinId` prop (usually the value read server-side from
 *           the `salon_os_skin` cookie in `[locale]/layout.tsx`)
 *        b. `localStorage.getItem('salon_os.skin')` (client-only)
 *        c. `DEFAULT_SKIN_ID`
 *   2. Apply the active skin to the DOM by setting
 *        `document.documentElement.dataset.skin = skinId`
 *      which the CSS in `globals.css` picks up via `[data-skin="…"]`.
 *   3. Persist the user's choice:
 *        - `localStorage` (for fast client boot)
 *        - `document.cookie` with `salon_os_skin` (so SSR can pre-paint on
 *          subsequent navigations — 1-year expiry, Lax SameSite, Path=/)
 *   4. Lazily inject `<link rel="stylesheet">` tags for a skin's
 *      `fontImports` exactly once.
 *
 * NO interaction with the API layer, auth session, or `hooks/use-*` queries.
 */
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode
} from 'react';
// `React` is imported explicitly (not just hooks) so the classic JSX
// runtime — used by vitest's esbuild transform — resolves
// `React.createElement(...)` during unit tests. Next.js's automatic
// runtime in production simply ignores the extra default import.
void React;
import {
  DEFAULT_SKIN_ID,
  SKINS,
  isKnownSkinId,
  listSkins,
  resolveSkin
} from './registry';
import type { Skin, SkinId, SkinTokens } from './types';
import {
  SKIN_COOKIE_MAX_AGE,
  SKIN_COOKIE_NAME,
  SKIN_STORAGE_KEY
} from './provider-constants';

// Re-export for backwards-compatible imports (tests, utilities).
export { SKIN_STORAGE_KEY, SKIN_COOKIE_NAME, SKIN_COOKIE_MAX_AGE };

/**
 * Build one CSS block per skin, keyed by `[data-skin="<id>"]`.
 *
 * We emit this as a single `<style>` tag inside `SkinProvider` so:
 *   - Adding a skin requires NO edits to `globals.css` — just register in
 *     `registry.ts` and the provider picks it up on next render.
 *   - The default skin's values already live in `globals.css :root`, so a
 *     user landing on the default skin never sees a mismatch between the
 *     compiled Tailwind bundle and the provider's emitted styles.
 */
function buildSkinStylesheet(): string {
  const skins = listSkins();
  const blocks: string[] = [];
  for (const skin of skins) {
    // Default skin already rendered in globals.css :root. Re-emitting is
    // safe (specificity ties → later block wins, identical values) but we
    // skip it to keep the injected stylesheet slim.
    if (skin.id === DEFAULT_SKIN_ID) continue;
    const decls = (Object.entries(skin.tokens) as [keyof SkinTokens, string][])
      .map(([k, v]) => `  ${k}: ${v};`)
      .join('\n');
    blocks.push(`[data-skin="${skin.id}"] {\n${decls}\n}`);
  }
  return blocks.join('\n\n');
}

/** Module-level memo — tokens are static per bundle. */
let memoizedSheet: string | null = null;
function getSkinStylesheet(): string {
  if (memoizedSheet === null) memoizedSheet = buildSkinStylesheet();
  return memoizedSheet;
}

interface SkinContextValue {
  skin: Skin;
  skinId: SkinId;
  /** Change the active skin. Unknown ids silently fall back to default. */
  setSkin: (id: SkinId) => void;
  /** All registered skins (default first, then sorted). */
  available: Skin[];
}

const SkinContext = createContext<SkinContextValue | null>(null);

/** Read a cookie value client-side. Returns null on SSR / missing. */
function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const prefix = `${name}=`;
  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith(prefix));
  if (!match) return null;
  try {
    return decodeURIComponent(match.slice(prefix.length));
  } catch {
    return null;
  }
}

/** Write `salon_os_skin=id; Max-Age=…; Path=/; SameSite=Lax`. */
function writeCookie(name: string, value: string): void {
  if (typeof document === 'undefined') return;
  const encoded = encodeURIComponent(value);
  document.cookie = `${name}=${encoded}; Max-Age=${SKIN_COOKIE_MAX_AGE}; Path=/; SameSite=Lax`;
}

/** Read from localStorage — null on SSR / missing / blocked (Safari private). */
function readStorage(key: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Safari private mode / disabled storage — silent fall-through, cookie
    // still works as the secondary persistence layer.
  }
}

/**
 * Apply a skin to the DOM by toggling the root element's `data-skin`
 * attribute. `globals.css` maps the attribute to concrete CSS var values.
 *
 * Idempotent — safe to call repeatedly with the same id.
 */
function applySkinToDom(skinId: SkinId): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.skin = skinId;
}

/**
 * Inject `<link rel="stylesheet">` tags for each URL in `fontImports`,
 * deduplicated across calls via a module-level Set. Skins that rely on the
 * root layout's preloaded faces (default skin) pass no imports and short-
 * circuit this entirely.
 */
const injectedFontUrls = new Set<string>();
function injectFontImports(urls: readonly string[] | undefined): void {
  if (!urls || urls.length === 0) return;
  if (typeof document === 'undefined') return;
  for (const url of urls) {
    if (injectedFontUrls.has(url)) continue;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = url;
    link.dataset.skinFont = 'true';
    document.head.appendChild(link);
    injectedFontUrls.add(url);
  }
}

export interface ThemeProviderProps {
  children: ReactNode;
  /**
   * Skin id resolved by the server layout from the `salon_os_skin` cookie.
   * If present, seeds the initial state so there's no hydration flash.
   */
  initialSkinId?: string | null;
}

/**
 * Client-side provider for the skin system. Mount once, inside a Next.js
 * App Router server layout so `initialSkinId` can be passed down from the
 * cookie.
 */
export function SkinProvider({ children, initialSkinId }: ThemeProviderProps) {
  // Deterministic initial state — no client-only lookups during hydration
  // to avoid React's hydration-mismatch warnings. The client-side storage
  // value is reconciled in the `useEffect` below.
  const [skinId, setSkinIdState] = useState<SkinId>(() => {
    const seeded = isKnownSkinId(initialSkinId) ? initialSkinId! : DEFAULT_SKIN_ID;
    return seeded;
  });

  // On mount, reconcile with client-side storage. If the server had no
  // cookie but the browser has a localStorage pick, respect that instead.
  const hydratedRef = useRef(false);
  useEffect(() => {
    if (hydratedRef.current) return;
    hydratedRef.current = true;

    // Prefer the server-forwarded value — it was already applied to the DOM
    // and switching now would cause a visible flash. Only adopt storage
    // when the server had nothing (cookie absent).
    if (!isKnownSkinId(initialSkinId)) {
      const stored = readStorage(SKIN_STORAGE_KEY);
      if (stored && isKnownSkinId(stored) && stored !== skinId) {
        setSkinIdState(stored);
      }
    }
  }, [initialSkinId, skinId]);

  // Apply skin to the DOM any time it changes (including initial mount).
  // The server-rendered `<html data-skin>` already has the right value, so
  // this is a no-op on first paint — but it handles the storage-adoption
  // case above and every subsequent `setSkin` call.
  useEffect(() => {
    applySkinToDom(skinId);
    const skin = resolveSkin(skinId);
    injectFontImports(skin.fontImports);
  }, [skinId]);

  const setSkin = useCallback((next: SkinId) => {
    const resolved = isKnownSkinId(next) ? next : DEFAULT_SKIN_ID;
    setSkinIdState(resolved);
    writeStorage(SKIN_STORAGE_KEY, resolved);
    writeCookie(SKIN_COOKIE_NAME, resolved);
  }, []);

  const value = useMemo<SkinContextValue>(
    () => ({
      skin: resolveSkin(skinId),
      skinId,
      setSkin,
      available: listSkins()
    }),
    [skinId, setSkin]
  );

  // One style tag renders every registered skin's token block. Using
  // `dangerouslySetInnerHTML` is safe here — the content is generated from
  // the statically-typed `SkinTokens` interface and never from user input.
  const sheet = getSkinStylesheet();

  return (
    <SkinContext.Provider value={value}>
      {sheet.length > 0 && (
        <style
          data-salon-skin-sheet=""
          // eslint-disable-next-line react/no-danger
          dangerouslySetInnerHTML={{ __html: sheet }}
        />
      )}
      {children}
    </SkinContext.Provider>
  );
}

/**
 * Access the current skin, switch fn, and available list.
 *
 * Throws when called outside `<SkinProvider>` so missing wiring surfaces
 * loudly in dev rather than silently falling back.
 */
export function useSkin(): SkinContextValue {
  const ctx = useContext(SkinContext);
  if (!ctx) {
    throw new Error(
      'useSkin() must be used inside <SkinProvider> (wired in [locale]/layout.tsx)'
    );
  }
  return ctx;
}
