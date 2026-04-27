/**
 * Salon OS · Apple Minimal skin (id = "apple").
 *
 * Whitespace-first, near-white surfaces, refined grays, and Apple's canonical
 * near-black ink (#1d1d1f). Radii and shadows are intentionally subtle so the
 * UI reads as quiet marketing-page / Apple Store — negative space carries the
 * hierarchy, not heavy chrome.
 *
 * Fonts: SF Pro Text with platform fallbacks (no web-font import needed;
 * Apple's own stack is present on macOS / iOS / iPadOS, and the
 * `-apple-system` / `BlinkMacSystemFont` fallback chain resolves cleanly on
 * every other platform).
 */
import type { Skin } from './types';

export const appleSkin: Skin = {
  id: 'apple',
  displayName: {
    zh: '苹果风 · 极简',
    en: 'Apple · Minimal'
  },
  preview: {
    // Apple blue, near-white canvas, near-black ink — instantly recognisable.
    primary: '#0071e3',
    bg: '#f5f5f7',
    accent: '#1d1d1f'
  },
  tokens: {
    // ── Surfaces / backgrounds ─────────────────────────────────────────
    '--color-bg': '#f5f5f7',              // Apple.com canvas — near-white gray
    '--color-bg-muted': '#ebebef',        // slightly deeper wash for sections
    '--color-surface': '#ffffff',         // pure white card
    '--color-surface-raised': '#ffffff',  // raised card — no tint, shadow lifts it
    '--color-border': '#d2d2d7',          // hairline border, very light

    // ── Ink ────────────────────────────────────────────────────────────
    '--color-text': '#1d1d1f',            // Apple's canonical near-black
    '--color-text-muted': '#6e6e73',      // secondary gray from marketing pages

    // ── Brand ──────────────────────────────────────────────────────────
    '--color-brand': '#0071e3',           // Apple blue (buttons / links)
    '--color-brand-fg': '#ffffff',        // white-on-blue for contrast

    // ── Semantic ───────────────────────────────────────────────────────
    '--color-accent': '#e8e8ed',          // soft gray chip / tag background
    '--color-success': '#34c759',         // iOS system green
    '--color-warning': '#ff9500',         // iOS system orange
    '--color-danger': '#ff3b30',          // iOS system red

    // ── Typography — SF Pro with platform fallbacks (no web-font import) ──
    '--font-sans':
      '"SF Pro Text", -apple-system, BlinkMacSystemFont, system-ui, sans-serif',
    '--font-mono':
      '"SF Mono", ui-monospace, Menlo, Monaco, "Cascadia Mono", monospace',
    '--font-display':
      '"SF Pro Display", -apple-system, BlinkMacSystemFont, system-ui, sans-serif',

    // ── Radii — moderate, never aggressive ─────────────────────────────
    '--radius-sm': '0.375rem',            // 6px · inputs / small chips
    '--radius-md': '0.5rem',              // 8px · general controls
    '--radius-lg': '0.75rem',             // 12px · cards
    '--radius-xl': '1rem',                // 16px · modals / hero blocks

    // ── Shadows — subtle, short-range; whitespace does the heavy lifting ─
    '--shadow-sm': '0 1px 2px rgb(0 0 0 / 0.04)',
    '--shadow-md': '0 4px 10px rgb(0 0 0 / 0.08)',
    '--shadow-lg': '0 12px 32px rgb(0 0 0 / 0.12)'
  },
  fontImports: []
};
