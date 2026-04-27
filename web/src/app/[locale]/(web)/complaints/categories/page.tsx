'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Settings, Lock } from 'lucide-react';
import { Card, CardContent, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { SeverityBadge } from '@/components/complaints/severity-badge';
import { COMPLAINT_CATEGORIES } from '@/lib/fixtures/complaints';
import { COMPLAINT_SETTINGS } from '@/lib/fixtures/complaints/settings';

export default function ComplaintCategoriesPage() {
  const t = useTranslations('complaints.categories');

  return (
    <div className="flex flex-col gap-6 px-4 py-6 lg:px-8 lg:py-8">
      {/* Header */}
      <header className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="font-display text-3xl italic text-foreground lg:text-4xl">
            {t('title')}
          </h1>
          <p className="text-sm text-foreground-soft">{t('subtitle')}</p>
        </div>
        <div className="flex items-center gap-2 rounded-md border border-border bg-surface/50 px-3 py-2 text-xs text-muted-foreground">
          <Lock className="size-3.5" />
          {t('editInC6')}
        </div>
      </header>

      {/* SLA Settings card (read-only from fixture) */}
      <Card>
        <CardContent className="space-y-3 p-5">
          <div className="flex items-center gap-2">
            <Settings className="size-4 text-muted-foreground" aria-hidden />
            <CardDescription className="text-[11px] uppercase tracking-wide">
              {t('slaSettings')}
            </CardDescription>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <SettingRow
              label={t('sla.hours')}
              value={`${COMPLAINT_SETTINGS.default_sla_hours}h`}
            />
            <SettingRow
              label={t('sla.p0AutoEscalate')}
              value={COMPLAINT_SETTINGS.p0_auto_escalate ? t('yes') : t('no')}
            />
            <SettingRow
              label={t('sla.p1EscalateAt')}
              value={`${COMPLAINT_SETTINGS.p1_escalate_at_pct}%`}
            />
          </div>
          <p className="text-[11px] text-muted-foreground">
            {t('settingsSource')}
          </p>
        </CardContent>
      </Card>

      {/* Category list */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-foreground-soft">
          {t('categoriesSection')} ({COMPLAINT_CATEGORIES.length})
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {COMPLAINT_CATEGORIES.map((cat, i) => (
            <Card key={cat.id}>
              <CardContent className="space-y-3 p-5">
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-0.5">
                    <p className="font-medium leading-snug">{cat.label}</p>
                    <p className="font-mono text-[10px] text-muted-foreground">
                      {cat.id}
                    </p>
                  </div>
                  <SeverityBadge severity={cat.defaultSeverity} />
                </div>
                <p className="text-sm text-foreground-soft">{cat.description}</p>
                <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                  <span>{t('seed', { n: i + 1 })}</span>
                  <Badge variant="outline" className="text-[9px]">
                    {t('readOnly')}
                  </Badge>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}

function SettingRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-border/60 bg-surface/40 p-3">
      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 font-mono text-sm font-semibold tabular-nums">{value}</p>
    </div>
  );
}
