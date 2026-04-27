/**
 * Salon OS · Server-side skin resolution (Wave A).
 *
 * Read the `salon_os_skin` cookie in server components (RSC / layouts)
 * and return a valid Skin id, with fallback to the default.
 *
 * Use this in `app/layout.tsx` / `app/[locale]/layout.tsx` to:
 *   1. Seed `<html data-skin="…">` so there's NO flash-of-wrong-skin on
 *      first paint (SSR / RSC render already paints with the right tokens).
 *   2. Seed `<SkinProvider initialSkinId={…}>` so client-side hydration
 *      matches the server-rendered HTML exactly.
 *
 * Does NOT touch the API layer, the auth session, or any data hooks.
 */
import { cookies } from 'next/headers';
import { DEFAULT_SKIN_ID, isKnownSkinId } from './registry';
import { SKIN_COOKIE_NAME } from './provider-constants';

/**
 * Read the skin cookie and return a valid skin id.
 * Returns `DEFAULT_SKIN_ID` if the cookie is absent, malformed, or names
 * an unknown skin — callers can blindly use the return value.
 */
export async function getServerSkinId(): Promise<string> {
  try {
    const jar = await cookies();
    const raw = jar.get(SKIN_COOKIE_NAME)?.value ?? null;
    if (isKnownSkinId(raw)) return raw!;
    return DEFAULT_SKIN_ID;
  } catch {
    // `cookies()` throws if called outside a request scope; in that case
    // (unlikely but defensive) we simply fall back.
    return DEFAULT_SKIN_ID;
  }
}
