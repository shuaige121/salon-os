import type { CmdPaletteLocale } from './_messages';
import { CmdPaletteWorkspace } from './_cmd-palette-workspace';

/**
 * Cmd-palette cashier variant — Linear / Superhuman style.
 * Route: /[locale]/cashier-styles/cmd-palette
 *
 * Server shell → hands locale down to the client workspace.
 * i18n strings live in _messages.ts (inline) — does NOT touch
 * web/messages/zh-CN.json or en.json.
 */
export default async function CmdPalettePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const safeLocale = (locale === 'zh-CN' ? 'zh-CN' : 'en') satisfies CmdPaletteLocale;

  return <CmdPaletteWorkspace locale={safeLocale} />;
}
