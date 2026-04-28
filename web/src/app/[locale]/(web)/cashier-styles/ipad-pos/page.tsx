import type { IpadPosLocale } from './_messages';
import { IpadPosWorkspace } from './_ipad-pos-workspace';

/**
 * iPad POS cashier variant — Square/Toast-style.
 * Route: /[locale]/cashier-styles/ipad-pos
 *
 * Server shell → hands locale down to the client workspace.
 * i18n strings live in _messages.ts (inline) — does NOT touch
 * web/messages/zh-CN.json or en.json.
 */
export default async function IpadPosPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const safeLocale = (locale === 'zh-CN' ? 'zh-CN' : 'en') satisfies IpadPosLocale;

  return <IpadPosWorkspace locale={safeLocale} />;
}
