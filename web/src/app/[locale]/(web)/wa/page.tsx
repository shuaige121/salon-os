/**
 * 404 hotfix (2026-04-24) — `/wa` had no index page. Sidebar entry points at
 * `/wa/history` but direct navigation (and some external links) used to 404.
 * Redirect to the broadcast console — the main operational entry point for
 * WA — matching the contract brief.
 */
import { redirect } from '@/i18n/navigation';

export default async function WaIndexPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  redirect({ href: '/wa/broadcast', locale });
}
