import type { WalletLocale } from './_messages';
import { WalletWorkspace } from './_wallet-workspace';

/**
 * Wallet-card cashier variant — Apple Wallet style.
 * Route: /[locale]/cashier-styles/wallet-card
 *
 * Server shell → hands locale down to the client workspace.
 * i18n strings live in _messages.ts (inline) — does NOT touch
 * web/messages/zh-CN.json or en.json.
 */
export default async function WalletCardPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const safeLocale = (locale === 'zh-CN' ? 'zh-CN' : 'en') satisfies WalletLocale;

  return <WalletWorkspace locale={safeLocale} />;
}
