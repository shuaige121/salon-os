/**
 * Salon OS · Skin / Theme contract.
 *
 * A "Skin" is a bundle of CSS custom-property values applied at runtime via
 * `<html data-skin="...">`. Swapping skins re-paints the entire visual layer
 * without any change to component markup, API bindings, or business logic.
 *
 * ────────────────────────────────────────────────────────────────────────
 *  Design rules (contract for Wave B designer agents):
 * ────────────────────────────────────────────────────────────────────────
 *  1. Skins set VALUES of CSS vars only. They MUST NOT assume a specific
 *     component tree or override selectors directly.
 *  2. All colour values are passed through Tailwind 4's `@theme` pipeline
 *     via `var(--color-…)`. Use any valid CSS colour (oklch / oklab / rgb /
 *     hsl / hex) — prefer `oklch()` for perceptually uniform palettes.
 *  3. Data-bound text (`{order.gross_cents}`, `{member.full_name}`, etc.) is
 *     an API contract; a skin styles the WRAPPING element, never the data.
 *  4. `id` is stable and machine-readable (kebab-case, ASCII). UI labels
 *     live in `displayName` (bilingual zh / en).
 *  5. `preview` drives the skin-switcher swatch — keep the 3 values visually
 *     representative so users can tell skins apart at a glance.
 */

/** Identifier for a skin. Kebab-case, ASCII, stable forever. */
export type SkinId = string;

/** Small bilingual label pair used in menus / swatches. */
export interface SkinDisplayName {
  zh: string;
  en: string;
}

/** 3-dot swatch shown in the skin switcher. Raw CSS colour strings. */
export interface SkinPreview {
  primary: string;
  bg: string;
  accent: string;
}

/**
 * The full set of CSS custom properties a skin controls.
 *
 * Every property is required — a skin must fully describe the visual layer
 * so there is no "partial skin" that accidentally inherits from another.
 * Optional flavour (`--font-display`) has a sensible default in the base
 * skin; other skins may repeat it verbatim.
 */
export interface SkinTokens {
  // ── Colour scale ──────────────────────────────────────────────────────
  '--color-bg': string;
  '--color-bg-muted': string;
  '--color-surface': string;
  '--color-surface-raised': string;
  '--color-border': string;
  '--color-text': string;
  '--color-text-muted': string;
  '--color-brand': string;
  '--color-brand-fg': string;
  '--color-accent': string;
  '--color-success': string;
  '--color-warning': string;
  '--color-danger': string;

  // ── Typography ────────────────────────────────────────────────────────
  '--font-sans': string;
  '--font-mono': string;
  /** Optional headline / display face (may equal `--font-sans`). */
  '--font-display': string;

  // ── Radii ─────────────────────────────────────────────────────────────
  '--radius-sm': string;
  '--radius-md': string;
  '--radius-lg': string;
  '--radius-xl': string;

  // ── Shadows ───────────────────────────────────────────────────────────
  '--shadow-sm': string;
  '--shadow-md': string;
  '--shadow-lg': string;
}

/**
 * Top-level skin object. One entry per visual style in `registry.ts`.
 *
 * Wave B designer agents ship a Skin by appending an entry to the registry;
 * they do NOT modify `globals.css`, `types.ts`, or any component files.
 */
export interface Skin {
  /** Stable id (kebab-case). Used as `<html data-skin="…">` value. */
  id: SkinId;
  /** Bilingual display label for menus / switcher. */
  displayName: SkinDisplayName;
  /** 3-colour preview swatch for the switcher. */
  preview: SkinPreview;
  /** CSS custom property values applied when this skin is active. */
  tokens: SkinTokens;
  /**
   * Optional list of stylesheet URLs (Google Fonts, local @font-face bundles)
   * injected as `<link rel="stylesheet">` the first time the skin activates.
   * Only include URLs you control or trust — the skin switcher does not
   * sanitise them. Leave empty for skins that rely on the root layout's
   * preloaded faces (Inter / Fraunces / Geist Mono).
   */
  fontImports?: string[];
}
