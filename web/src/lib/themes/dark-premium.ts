/**
 * Salon OS · Dark Premium skin (id = "dark-premium").
 *
 * 暗夜尊享 / Dark Premium — obsidian black + champagne-gold palette for the
 * boutique-hotel / luxury-salon vibe. Mature, sophisticated, serif-led; the
 * antithesis of "gamer dark mode". The boss (zhuangyan) should feel it
 * matches his status when he opens the app in the evening after hours.
 *
 * Design intent:
 *  - Near-pure black canvases (`#0a0a0a`) with subtle warm tinting in the
 *    muted surface so large areas read as "velvet" rather than OLED void.
 *  - Champagne gold (`#d4af37`) is the brand colour; we use deep black ink
 *    on gold surfaces (`brand-fg` is `#0a0a0a`) so gold buttons carry
 *    serious weight instead of glowing like neon.
 *  - Moderate radii — over-rounded + dark reads toyish; we want the severe,
 *    editorial silhouette of a boutique concierge app.
 *  - Serif display face (Playfair Display / Noto Serif SC) elevates section
 *    headings and price cards with a quiet, magazine-like gravitas.
 *  - Shadows are directional and deep to carve raised cards out of the
 *    obsidian background without resorting to harsh borders.
 */
import type { Skin } from './types';

export const darkPremiumSkin: Skin = {
  id: 'dark-premium',
  displayName: {
    zh: '暗夜尊享',
    en: 'Dark Premium'
  },
  preview: {
    // Gold on obsidian, warm off-white accent — reads instantly as luxury.
    primary: '#d4af37',
    bg: '#0a0a0a',
    accent: '#f5f5f0'
  },
  tokens: {
    // ── Surfaces / backgrounds ─────────────────────────────────────────
    '--color-bg': '#0a0a0a',                        // near-pure obsidian
    '--color-bg-muted': '#14141a',                  // muted canvas (sidebars, wash)
    '--color-surface': '#1a1a1f',                   // card surface
    '--color-surface-raised': '#22222a',            // raised card / popovers
    '--color-border': '#2a2a30',                    // subtle border on dark

    // ── Ink ────────────────────────────────────────────────────────────
    '--color-text': '#f5f5f0',                      // warm off-white body text
    '--color-text-muted': '#9a9a95',                // secondary / metadata text

    // ── Brand ──────────────────────────────────────────────────────────
    '--color-brand': '#d4af37',                     // champagne gold
    '--color-brand-fg': '#0a0a0a',                  // deep black ink on gold

    // ── Semantic ───────────────────────────────────────────────────────
    '--color-accent': '#8b7355',                    // bronze / mocha for chips
    '--color-success': '#4ade80',                   // softer green on dark
    '--color-warning': '#facc15',                   // gold-adjacent amber
    '--color-danger': '#ef4444',                    // lacquer red

    // ── Typography — Inter body, Playfair Display for headings ─────────
    '--font-sans': `'Inter', -apple-system, BlinkMacSystemFont, system-ui, sans-serif`,
    '--font-mono': `'JetBrains Mono', ui-monospace, SFMono-Regular, monospace`,
    '--font-display': `'Playfair Display', 'Noto Serif SC', serif`,

    // ── Radii — moderate, editorial; over-rounded reads toyish on dark ─
    '--radius-sm': '0.25rem',                       // 4px · inputs / chips
    '--radius-md': '0.5rem',                        // 8px · general
    '--radius-lg': '0.75rem',                       // 12px · cards
    '--radius-xl': '1rem',                          // 16px · modals

    // ── Shadows — rich, directional; carve raised layers out of black ──
    '--shadow-sm': '0 1px 3px rgb(0 0 0 / 0.6)',
    '--shadow-md': '0 6px 16px rgb(0 0 0 / 0.55)',
    '--shadow-lg': '0 20px 50px rgb(0 0 0 / 0.7)'
  },
  fontImports: [
    'https://fonts.googleapis.com/css2?family=Playfair+Display:wght@500;700&family=Inter:wght@400;500;600&display=swap'
  ]
};
