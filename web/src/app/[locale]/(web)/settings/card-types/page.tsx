import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ArrowRight } from 'lucide-react';

export default async function CardTypesSettingsPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'settings' });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl italic">{t('menu.cardTypes')}</h2>
        <p className="mt-1 text-sm text-foreground-soft">{t('cardTypesSubtitle')}</p>
      </div>
      <Card className="rounded-lg border shadow-sm">
        <CardContent className="p-6 space-y-4">
          <p className="text-sm text-foreground-soft">
            会员卡类型（充值卡 / 次卡）在「方案」模块统一管理。
          </p>
          <Button asChild variant="outline" size="sm" className="gap-2">
            <Link href="/schemes">
              前往方案管理 <ArrowRight className="size-4" />
            </Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
