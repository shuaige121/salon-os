/**
 * Salon OS · Vibrant Fresh skin (id = "vibrant-fresh").
 *
 * Target vibe: bright teal/mint energy, youthful, modern spa / beauty SaaS feel.
 * Built for young stylists (andy / cindy / judy) — fun but not childish.
 *
 * Palette rationale:
 *  - Primary mint (#10b981 / emerald-500) = fresh, energetic, beauty-tech.
 *  - Amber accent (#fbbf24) sits opposite mint on the wheel → complementary
 *    pop for chips, pills, highlights without fighting the brand colour.
 *  - Deep-forest-green ink (#064e3b) keeps text readable on light bg while
 *    staying "in the family" (avoids the cold greys common in SaaS).
 *  - Generous radii + tinted mint shadows reinforce the "soft youthful"
 *    feel — nothing sharp, nothing corporate.
 */
import type { Skin } from './types';

export const vibrantFreshSkin: Skin = {
  id: 'vibrant-fresh',
  displayName: {
    zh: '清新薄荷',
    en: 'Vibrant Fresh'
  },
  preview: {
    // Mint + white + amber — the switcher swatch at a glance.
    primary: '#10b981',
    bg: '#ffffff',
    accent: '#fbbf24'
  },
  tokens: {
    // ── Surfaces / backgrounds ─────────────────────────────────────────
    '--color-bg': '#ffffff',                         // pure white canvas
    '--color-bg-muted': '#f0fdf4',                   // very light mint wash
    '--color-surface': '#ffffff',                    // card bg
    '--color-surface-raised': '#f7fee7',             // raised card — faint lime tint for lift
    '--color-border': '#bbf7d0',                     // light mint border

    // ── Ink ────────────────────────────────────────────────────────────
    '--color-text': '#064e3b',                       // deep forest green — nature-toned ink
    '--color-text-muted': '#6b7280',                 // neutral slate for secondary copy

    // ── Brand ──────────────────────────────────────────────────────────
    '--color-brand': '#10b981',                      // emerald-500 mint
    '--color-brand-fg': '#ffffff',                   // white-on-mint

    // ── Semantic ───────────────────────────────────────────────────────
    '--color-accent': '#fbbf24',                     // warm amber — complementary pop
    '--color-success': '#22c55e',                    // brighter grass green (distinct from brand)
    '--color-warning': '#f59e0b',                    // amber warning
    '--color-danger': '#ef4444',                     // clean red

    // ── Typography ─────────────────────────────────────────────────────
    '--font-sans': `'Inter', system-ui, sans-serif`,
    '--font-mono': `ui-monospace, SFMono-Regular, monospace`,
    '--font-display': `'Cal Sans', 'Inter', system-ui, sans-serif`,

    // ── Radii — generous / soft / youthful ─────────────────────────────
    '--radius-sm': '0.5rem',                         // 8px  · inputs
    '--radius-md': '0.75rem',                        // 12px · general
    '--radius-lg': '1rem',                           // 16px · cards
    '--radius-xl': '1.5rem',                         // 24px · modals

    // ── Shadows — mint-tinted, airy ────────────────────────────────────
    '--shadow-sm': '0 1px 3px rgb(16 185 129 / 0.1)',
    '--shadow-md': '0 4px 12px rgb(16 185 129 / 0.15)',
    '--shadow-lg': '0 12px 32px rgb(16 185 129 / 0.2)'
  },
  // Inter hosted by Google Fonts — reliable import so designers on fresh
  // machines don't fall back to system-ui unexpectedly.
  fontImports: [
    'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap'
  ]
};
