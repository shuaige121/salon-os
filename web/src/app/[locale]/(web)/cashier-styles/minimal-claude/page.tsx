/**
 * /[locale]/cashier-styles/minimal-claude
 *
 * Editorial-magazine cashier variant by A5 (Opus).
 *
 * Aesthetic commitment: editorial / magazine — column rules, drop-cap
 * headline, oversized italic serif numerals, single vermilion accent on
 * warm bone paper. Anti AI-slop: no Inter, no purple gradient, no
 * cookie-cutter card grid.
 *
 * Typography (Next.js next/font, scoped to this route via CSS variables):
 *   • Instrument Serif  → display / numerals / drop-cap
 *   • Instrument Sans   → body / labels
 *   • IBM Plex Mono     → meta, kbd, captions
 */
import type { Metadata } from 'next';
import { Instrument_Serif, Instrument_Sans, IBM_Plex_Mono } from 'next/font/google';
import { MinimalClaudeWorkspace } from './minimal-claude-workspace';
import './styles.css';

const serif = Instrument_Serif({
  subsets: ['latin'],
  weight: ['400'],
  style: ['normal', 'italic'],
  variable: '--mc-serif',
  display: 'swap'
});

const sans = Instrument_Sans({
  subsets: ['latin'],
  weight: ['400', '500'],
  style: ['normal', 'italic'],
  variable: '--mc-sans',
  display: 'swap'
});

const mono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['300', '400', '500'],
  variable: '--mc-mono',
  display: 'swap'
});

export const metadata: Metadata = {
  title: 'Minimal · Editorial Cashier',
  description: 'A quiet, editorial-magazine variant of the salon cashier — single accent, oversized serif, hairline rules.',
};

export default async function MinimalClaudePage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const safeLocale: 'zh-CN' | 'en' = locale === 'en' ? 'en' : 'zh-CN';

  return (
    <div className={`${serif.variable} ${sans.variable} ${mono.variable}`}>
      <MinimalClaudeWorkspace locale={safeLocale} />
    </div>
  );
}
