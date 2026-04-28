import { getTranslations } from 'next-intl/server';
import { Card, CardContent } from '@/components/ui/card';
import { BadgeDollarSign } from 'lucide-react';

export default async function StaffCostsSettingsPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'settings' });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl italic">{t('menu.staffCosts')}</h2>
        <p className="mt-1 text-sm text-foreground-soft">{t('staffCostsSubtitle')}</p>
      </div>
      <Card className="rounded-lg border shadow-sm">
        <CardContent className="flex items-start gap-3 p-6">
          <BadgeDollarSign className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
          <div className="space-y-1 text-sm">
            <p className="font-medium text-foreground">员工成本参数尚未接入后端</p>
            <p className="text-muted-foreground">
              原页面展示的是固定参考值。需要补店租分摊、CPF、SDL、FWL 和默认薪资的真实配置源后再恢复。
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
