/**
 * Salon OS · Tailwind v4 config (Wave A skin system).
 *
 * Tailwind 4 is CSS-first — the canonical theme source is the `@theme`
 * block inside `src/app/globals.css`, not a JS/TS config. That file
 * aliases every Tailwind colour utility (`bg-background`, `text-foreground`,
 * `bg-primary`, `border-border`, …) to a CSS variable that lives in the
 * skin layer, so swapping `<html data-skin="…">` repaints the whole tree
 * with NO rebuild.
 *
 * This file is kept only as a documented integration point for:
 *   - tooling that expects `tailwind.config.ts` to exist (IDE plugins,
 *     some CI lints)
 *   - future v4 → v5 migration where a JS config may become useful again
 *
 * DO NOT add colour / radius / shadow values here — they belong in
 * `src/lib/themes/*.ts` (source of truth) and flow through
 * `src/app/globals.css` (`@theme` + `[data-skin="…"]` blocks).
 *
 * @see src/app/globals.css for the real theme wiring.
 * @see src/lib/themes/types.ts for the Skin contract Wave B designers fill in.
 */
import type { Config } from 'tailwindcss';

const config: Config = {
  // v4 scans via `@content` in CSS or the default globs; we rely on the
  // default behaviour so Next.js App Router + shadcn/ui files are all
  // discovered without hand-curating paths here.
  content: [
    './src/**/*.{ts,tsx,mdx}',
    './node_modules/@salon-os/shared/**/*.{ts,tsx,mdx}'
  ]
};

export default config;
