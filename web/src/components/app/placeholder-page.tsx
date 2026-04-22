'use client';

import { ArrowLeft } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardTitle } from '@/components/ui/card';
import { Link } from '@/i18n/navigation';

/**
 * Generic placeholder used by every stub page so A2-A5 agents can replace the
 * body without touching the shell. Pass `titleKey`/`agent` for the label.
 */
export function PlaceholderPage({
  title,
  agent,
  backHref = '/dashboard'
}: {
  title: string;
  agent?: string;
  backHref?: string;
}) {
  const tPh = useTranslations('placeholder');

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-10 lg:py-14">
      <h1 className="font-display text-3xl text-foreground">{title}</h1>
      <Card>
        <CardContent className="flex flex-col gap-4 text-center sm:text-left">
          <CardTitle className="font-display italic text-2xl">
            {tPh('comingSoon')}
          </CardTitle>
          <CardDescription>
            {agent ? tPh('wipBy', { agent }) : null}
          </CardDescription>
          <div>
            <Button asChild variant="outline">
              <Link href={backHref} className="inline-flex items-center gap-2">
                <ArrowLeft className="size-4" /> {tPh('backHome')}
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
