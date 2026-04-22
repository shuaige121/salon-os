import { redirect } from '@/i18n/navigation';

/**
 * Scheme module index — immediately bounces to /schemes/card-type, the
 * default tab (CARD-ON-FILE-TYPE is the mrrj-standard entry to this module).
 */
export default async function SchemesIndexPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  redirect({ href: '/schemes/card-type', locale });
}
