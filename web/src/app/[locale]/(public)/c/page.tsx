import { getTranslations } from 'next-intl/server';
import { Sparkles } from 'lucide-react';
import { Card, CardContent, CardDescription, CardTitle } from '@/components/ui/card';

export default async function PublicHome({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'public' });

  return (
    <div className="flex flex-col gap-6">
      <header className="space-y-2 text-center">
        <div className="mx-auto inline-flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground">
          <Sparkles className="size-5" />
        </div>
        <h1 className="font-display text-3xl italic text-foreground">{t('welcome')}</h1>
      </header>
      <Card>
        <CardContent className="space-y-2 p-6 text-center">
          <CardTitle>{t('placeholder')}</CardTitle>
          <CardDescription>
            A3 will deliver: card balance, recent visits, complaint form.
          </CardDescription>
        </CardContent>
      </Card>
    </div>
  );
}
