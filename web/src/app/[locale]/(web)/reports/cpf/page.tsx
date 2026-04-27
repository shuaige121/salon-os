/**
 * 404 hotfix (2026-04-24) — `/reports/cpf` previously 404'd.
 * The canonical CPF compliance report lives at `/reports/compliance/cpf`
 * (matches the sidebar sub-nav in reports-submenu.tsx). Redirect there.
 */
import { redirect } from '@/i18n/navigation';

export default async function ReportsCpfRedirectPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  redirect({ href: '/reports/compliance/cpf', locale });
}
