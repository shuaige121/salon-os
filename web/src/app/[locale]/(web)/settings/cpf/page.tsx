import { getTranslations } from 'next-intl/server';
import { Card, CardContent } from '@/components/ui/card';
import { BadgeDollarSign } from 'lucide-react';

export default async function CpfSettingsPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'settings' });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl italic">{t('menu.cpf')}</h2>
        <p className="mt-1 text-sm text-foreground-soft">{t('cpfSubtitle')}</p>
      </div>
      <Card className="rounded-lg border shadow-sm">
        <CardContent className="flex items-start gap-3 p-6">
          <BadgeDollarSign className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
          <div className="space-y-1 text-sm">
            <p className="font-medium text-foreground">CPF / SDL / FWL 法定参数尚未接入后端</p>
            <p className="text-muted-foreground">
              页面已移除硬编码参考值。工资计算上线前，需要建立带生效日期的法定参数表并在 payroll 计算中引用。
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
