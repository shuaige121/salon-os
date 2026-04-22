import { getTranslations } from 'next-intl/server';
import {
  BadgeDollarSign,
  CalendarCheck,
  Receipt,
  Store,
  TrendingUp,
  Users
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

/**
 * C1 placeholder dashboard. Numbers are the REAL Dan Hana totals per
 * MASTER-PLAN §1 (35,172 members · 558,124 orders · $2.5M card liability · 17
 * stores, we show 16 active to leave room for the closed-store dynamic). A5
 * (reports) will replace this with live queries against journal_postings.
 */
const MOCK_STATS = [
  {
    key: 'members',
    value: '35,172',
    sub: '+412 last 30d',
    icon: Users,
    tone: 'success' as const
  },
  {
    key: 'orders',
    value: '558,124',
    sub: '$2.5M recurring',
    icon: Receipt,
    tone: 'default' as const
  },
  {
    key: 'cardLiability',
    value: '$2.5M',
    sub: '7.4% dormant',
    icon: BadgeDollarSign,
    tone: 'default' as const
  },
  {
    key: 'stores',
    value: '16 / 17',
    sub: '1 closing',
    icon: Store,
    tone: 'default' as const
  },
  {
    key: 'todayRevenue',
    value: '$38,204',
    sub: '+12.4% WoW',
    icon: TrendingUp,
    tone: 'success' as const
  },
  {
    key: 'activeStaff',
    value: '284',
    sub: '38 on leave',
    icon: CalendarCheck,
    tone: 'default' as const
  }
];

export default async function DashboardPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'dashboard' });
  const tStats = await getTranslations({ locale, namespace: 'dashboard.stats' });

  const dateFmt = new Intl.DateTimeFormat(locale === 'zh-CN' ? 'zh-SG' : 'en-SG', {
    dateStyle: 'full',
    timeZone: 'Asia/Singapore'
  });
  const today = dateFmt.format(new Date());

  return (
    <div className="flex flex-col gap-8 px-4 py-8 lg:px-8">
      <header className="space-y-2">
        <h1 className="font-display text-4xl italic text-foreground lg:text-5xl">
          {t('greetingNamed', { name: 'Joe' })}
        </h1>
        <p className="text-foreground-soft">
          {t('subtitle', { date: today })}
        </p>
      </header>

      <section
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3"
        aria-label="Key metrics"
      >
        {MOCK_STATS.map((stat) => {
          const Icon = stat.icon;
          return (
            <Card key={stat.key} className="transition-shadow hover:shadow-md">
              <CardContent className="flex items-start gap-4 p-6">
                <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent text-primary">
                  <Icon className="size-5" aria-hidden />
                </div>
                <div className="flex-1 space-y-1">
                  <CardDescription>{tStats(stat.key as Parameters<typeof tStats>[0])}</CardDescription>
                  <CardTitle className="font-mono text-3xl font-semibold tracking-tight tabular-nums">
                    {stat.value}
                  </CardTitle>
                  <Badge variant={stat.tone} className="mt-1">
                    {stat.sub}
                  </Badge>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </section>

      <section
        className="rounded-lg border border-dashed border-border bg-surface/50 p-6 text-sm text-muted-foreground"
        aria-label="Next up"
      >
        <p className="font-medium text-foreground">
          Next up · C2-C6 agents will land here:
        </p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>C2 cashier — POS flow (A2)</li>
          <li>C3 members + WhatsApp + complaints (A3)</li>
          <li>C4 staff + attendance + HR (A4)</li>
          <li>C5 reports + bills (A5)</li>
        </ul>
      </section>
    </div>
  );
}
