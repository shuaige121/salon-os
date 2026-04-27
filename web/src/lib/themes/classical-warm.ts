/**
 * Salon OS · Classical Warm skin (id = "classical-warm").
 *
 * 经典暖调 — a traditional Chinese salon aesthetic built around saddle-brown,
 * warm cream, and rose (胭脂). Evokes established family-run beauty parlors:
 * reassuring, trustworthy, and welcoming to older / traditional customers.
 *
 * Palette anchors:
 *   • Primary brand:  #8b4513  saddle-brown terracotta (传统中式红棕)
 *   • Background:     #faf5ee  warm beige cream
 *   • Accent:         #c1666b  rose / 胭脂 chip
 *   • Display face:   Noto Serif SC (宋体) for a classical headline feel.
 *
 * Radii are restrained — traditional interiors read less "soft-rounded".
 * Shadows carry a warm brown tint so cards feel like wood-framed inserts on
 * linen rather than cold cutouts on paper.
 */
import type { Skin } from './types';

export const classicalWarmSkin: Skin = {
  id: 'classical-warm',
  displayName: {
    zh: '经典暖调',
    en: 'Classical Warm'
  },
  preview: {
    // Saddle-brown + cream + rose chip — instantly reads as 中式传统沙龙.
    primary: '#8b4513',
    bg: '#faf5ee',
    accent: '#c1666b'
  },
  tokens: {
    // ── Surfaces / backgrounds ─────────────────────────────────────────
    '--color-bg': '#faf5ee',                         // warm beige / cream
    '--color-bg-muted': '#f0e8d9',                   // muted straw wash
    '--color-surface': '#ffffff',                    // white cards pop on beige
    '--color-surface-raised': '#fcfaf5',             // raised card (ivory)
    '--color-border': '#e8dcc3',                     // soft straw border

    // ── Ink ────────────────────────────────────────────────────────────
    '--color-text': '#3d2817',                       // deep warm brown
    '--color-text-muted': '#8b7355',                 // mocha secondary

    // ── Brand ──────────────────────────────────────────────────────────
    '--color-brand': '#8b4513',                      // saddle-brown terracotta
    '--color-brand-fg': '#faf5ee',                   // cream-on-brown

    // ── Semantic ───────────────────────────────────────────────────────
    '--color-accent': '#c1666b',                     // 胭脂 rose chip
    '--color-success': '#52a353',                    // earthy green
    '--color-warning': '#d4a017',                    // mustard / amber
    '--color-danger': '#c23333',                     // red-brown (warm palette)

    // ── Typography — Noto SC family loaded via fontImports below ───────
    '--font-sans': `"Noto Sans SC", "PingFang SC", -apple-system, system-ui, sans-serif`,
    '--font-mono': `"Noto Sans Mono CJK SC", ui-monospace, monospace`,
    '--font-display': `"Noto Serif SC", "Songti SC", "STSong", serif`,

    // ── Radii — restrained, traditional ────────────────────────────────
    '--radius-sm': '0.25rem',                        // 4px  · inputs
    '--radius-md': '0.375rem',                       // 6px  · general
    '--radius-lg': '0.5rem',                         // 8px  · cards
    '--radius-xl': '0.75rem',                        // 12px · modals

    // ── Shadows — warm saddle-brown tint, soft ─────────────────────────
    '--shadow-sm': '0 1px 2px rgb(139 69 19 / 0.08)',
    '--shadow-md': '0 4px 10px rgb(139 69 19 / 0.12)',
    '--shadow-lg': '0 10px 28px rgb(139 69 19 / 0.18)'
  },
  fontImports: [
    'https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@400;500;700&family=Noto+Serif+SC:wght@500;700&display=swap'
  ]
};
