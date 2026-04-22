import { redirect } from '@/i18n/navigation';

export default async function WebIndex({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  redirect({ href: '/dashboard', locale: locale as 'zh-CN' | 'en' });
}
