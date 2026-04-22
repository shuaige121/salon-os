import { getTranslations } from 'next-intl/server';
import { QrCode, ScanLine } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Card, CardContent, CardDescription, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

export default async function MobileHome({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'mobile' });

  return (
    <div className="flex flex-col gap-5 py-6">
      <header className="space-y-1">
        <p className="text-sm text-muted-foreground">Staff PWA · iPhone SE ready</p>
        <h1 className="font-display text-3xl italic text-foreground">{t('welcome')}</h1>
      </header>

      <Card>
        <CardContent className="flex flex-col gap-3 p-5">
          <div className="flex items-center gap-3">
            <div className="flex size-11 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <ScanLine className="size-5" />
            </div>
            <div className="flex-1">
              <CardTitle className="text-base">{t('clock')}</CardTitle>
              <CardDescription>{t('clockSub')}</CardDescription>
            </div>
          </div>
          <Button asChild className="w-full">
            <Link href="/m/clock">
              <QrCode className="size-4" /> {t('clock')}
            </Link>
          </Button>
        </CardContent>
      </Card>

      <p className="pt-2 text-xs text-muted-foreground">
        A4 will flesh out clock / my-attendance / payslip in Phase 1.
      </p>
    </div>
  );
}
