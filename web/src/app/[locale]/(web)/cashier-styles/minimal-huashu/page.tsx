import type { MinimalHuashuLocale } from './_messages';
import { MinimalHuashuWorkspace } from './_minimal-huashu-workspace';

/**
 * Cashier variant · Huashu-Design 流派 18 — Kenya Hara《空的设计》
 * Route: /[locale]/cashier-styles/minimal-huashu
 *
 * 哲学：减法即设计。80%+ 留白；三层白；发丝分隔线 0.5px；一年只用一次的赤土。
 * 与 A5（西方包豪斯/瑞士网格极简）严格反差：A5 重结构与对比，本变体重沉默与气口。
 *
 * Server shell → 把 locale 传给 client workspace。i18n 全在 _messages.ts 里。
 */
export default async function MinimalHuashuPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const safeLocale = (locale === 'zh-CN' ? 'zh-CN' : 'en') satisfies MinimalHuashuLocale;

  return <MinimalHuashuWorkspace locale={safeLocale} />;
}
