/**
 * Salon OS · Default skin (id = "default").
 *
 * Mirrors the existing Claude-cinnamon palette declared in `globals.css`
 * so the app LOOKS identical to today when no skin is selected. The values
 * here are the canonical baseline; `globals.css :root` keeps the same
 * values so there is no flash before the `[data-skin]` selector resolves.
 *
 * NOTE: this file is the source of truth that Wave B designer agents
 * reference when drafting new skins. Keep the comments explaining WHY each
 * token matters — designers need the "intent" not just the value.
 */
import type { Skin } from './types';

export const DEFAULT_SKIN_ID = 'default';

export const defaultSkin: Skin = {
  id: DEFAULT_SKIN_ID,
  displayName: {
    zh: '默认 · Claude 肉桂',
    en: 'Default · Claude Cinnamon'
  },
  preview: {
    // Warm cinnamon + cream — matches the current brand feel.
    primary: 'oklch(0.63 0.135 40)',
    bg: 'oklch(0.982 0.008 78)',
    accent: 'oklch(0.93 0.020 75)'
  },
  tokens: {
    // ── Surfaces / backgrounds ─────────────────────────────────────────
    '--color-bg': 'oklch(0.982 0.008 78)',           // #FAF9F5 warm cream
    '--color-bg-muted': 'oklch(0.965 0.010 75)',     // slightly darker wash
    '--color-surface': 'oklch(0.965 0.010 75)',      // card bg
    '--color-surface-raised': 'oklch(1 0 0)',        // raised card (pure white)
    '--color-border': 'oklch(0.90 0.012 72)',        // soft warm border

    // ── Ink ────────────────────────────────────────────────────────────
    '--color-text': 'oklch(0.22 0.010 60)',          // warm ink
    '--color-text-muted': 'oklch(0.42 0.010 60)',    // secondary text

    // ── Brand ──────────────────────────────────────────────────────────
    '--color-brand': 'oklch(0.63 0.135 40)',         // #C46954 cinnamon
    '--color-brand-fg': 'oklch(0.99 0.005 85)',      // white-on-cinnamon

    // ── Semantic ───────────────────────────────────────────────────────
    '--color-accent': 'oklch(0.93 0.020 75)',        // cream accent bar
    '--color-success': 'oklch(0.68 0.130 150)',      // sage green
    '--color-warning': 'oklch(0.78 0.130 80)',       // honey
    '--color-danger': 'oklch(0.60 0.180 25)',        // crimson (not pure red)

    // ── Typography — variable fonts loaded in root layout ──────────────
    '--font-sans': `'Inter', 'Inter Variable', ui-sans-serif, system-ui, sans-serif`,
    '--font-mono': `'Geist Mono', 'JetBrains Mono', ui-monospace, monospace`,
    '--font-display': `'Fraunces', 'Fraunces Variable', 'Newsreader', 'Source Serif Pro', Georgia, serif`,

    // ── Radii — generous "soft" corners ────────────────────────────────
    '--radius-sm': '0.625rem',                       // 10px · inputs
    '--radius-md': '0.875rem',                       // 14px · general
    '--radius-lg': '1.125rem',                       // 18px · cards
    '--radius-xl': '1.5rem',                         // 24px · modals

    // ── Shadows — warm-tinted, very soft ───────────────────────────────
    '--shadow-sm':
      '0 1px 3px 0 rgb(55 40 30 / 0.06), 0 1px 2px -1px rgb(55 40 30 / 0.04)',
    '--shadow-md':
      '0 4px 8px -2px rgb(55 40 30 / 0.08), 0 2px 4px -2px rgb(55 40 30 / 0.05)',
    '--shadow-lg':
      '0 10px 20px -4px rgb(55 40 30 / 0.10), 0 4px 8px -4px rgb(55 40 30 / 0.06)'
  }
};
