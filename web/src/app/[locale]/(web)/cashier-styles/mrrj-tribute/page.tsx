/**
 * /[locale]/cashier-styles/mrrj-tribute
 *
 * 茂日致敬 (mrrj-tribute) — 致敬中国茂日 mrrjvip 老 ERP 收银风格。
 * RSC shell → client workspace; 无需 next-intl server translations。
 */
import type { Metadata } from 'next';
import { MRRJWorkspace } from './mrrj-workspace';

export const metadata: Metadata = {
  title: '茂日致敬 POS · mrrj-tribute',
  description: 'High-density ERP-style cashier — mrrjvip tribute build',
};

export default async function MRRJTributePage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const safeLocale = locale === 'en' ? 'en' : 'zh-CN';

  return <MRRJWorkspace locale={safeLocale} />;
}
