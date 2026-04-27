/**
 * Salon OS · Skin registry (Wave A foundation).
 *
 * Wave B designer agents extend this map with additional skins:
 *
 *   import { appleSkin } from './apple';
 *   export const SKINS = {
 *     [defaultSkin.id]: defaultSkin,
 *     [appleSkin.id]: appleSkin,
 *     …
 *   };
 *
 * Naming convention for `id`:
 *   - kebab-case, ASCII only
 *   - concept-first ("apple", "dark-premium", "minimal-zen")
 *   - reserve "default" for the baseline Claude-cinnamon skin
 *   - avoid personal / dated / marketing-y names (keep stable across
 *     rebrands; bilingual display names cover marketing angle)
 */
import { defaultSkin } from './default';
import { appleSkin } from './apple';
import { darkPremiumSkin } from './dark-premium';
import { vibrantFreshSkin } from './vibrant-fresh';
import { classicalWarmSkin } from './classical-warm';
import { DEFAULT_SKIN_ID } from './default';
import type { Skin, SkinId } from './types';

export { DEFAULT_SKIN_ID };

/**
 * Authoritative registry — one entry per available skin.
 *
 * The keys match each skin's `.id` — enforced at runtime by `registerSkin`
 * (not exported) and at build time by TypeScript. Wave B PRs should add
 * new skins by editing this file only.
 */
export const SKINS: Record<SkinId, Skin> = {
  [defaultSkin.id]: defaultSkin,
  [appleSkin.id]: appleSkin,
  [darkPremiumSkin.id]: darkPremiumSkin,
  [vibrantFreshSkin.id]: vibrantFreshSkin,
  [classicalWarmSkin.id]: classicalWarmSkin
};

/** Ordered list for menus / switcher iteration. Default first, then sorted. */
export function listSkins(): Skin[] {
  const entries = Object.values(SKINS);
  const defaults = entries.filter((s) => s.id === DEFAULT_SKIN_ID);
  const others = entries
    .filter((s) => s.id !== DEFAULT_SKIN_ID)
    .sort((a, b) => a.displayName.en.localeCompare(b.displayName.en));
  return [...defaults, ...others];
}

/**
 * Resolve a skin id to a concrete Skin, falling back to the default skin
 * when the id is unknown (e.g. a designer agent was rolled back, a stale
 * cookie from a previous deploy is in flight, or a typo in a URL).
 *
 * Never throws — callers rely on this to be safe on both server and client.
 */
export function resolveSkin(id: string | null | undefined): Skin {
  if (id && Object.prototype.hasOwnProperty.call(SKINS, id)) {
    return SKINS[id]!;
  }
  return SKINS[DEFAULT_SKIN_ID]!;
}

/** True if `id` points at a registered skin. */
export function isKnownSkinId(id: string | null | undefined): boolean {
  return !!id && Object.prototype.hasOwnProperty.call(SKINS, id);
}
