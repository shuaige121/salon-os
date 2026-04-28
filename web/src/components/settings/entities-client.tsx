'use client';

import { useState } from 'react';
import useSWR from 'swr';
import { AlertTriangle, Building2, CheckCircle2, Edit2, XCircle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { apiFetch } from '@/lib/api/client';

interface EntityRow {
  id: string;
  uen: string;
  legal_name: string;
  trading_name: string | null;
  entity_type: string;
  gst_registered: 0 | 1;
  gst_number: string | null;
  status: string;
}

interface SettingsStoresResponse {
  ok: true;
  entities: EntityRow[];
}

export function EntitiesClient() {
  const [selected, setSelected] = useState<string | null>(null);
  const { data, error, isLoading, mutate } = useSWR<SettingsStoresResponse>(
    '/api/settings/stores',
    () => apiFetch<SettingsStoresResponse>('/api/settings/stores')
  );
  const entities = data?.entities ?? [];

  if (isLoading) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 2 }).map((_, i) => (
          <Card key={i} className="rounded-lg border shadow-sm">
            <CardContent className="p-4">
              <div className="h-5 w-48 animate-pulse rounded bg-muted/60" />
              <div className="mt-3 h-4 w-60 animate-pulse rounded bg-muted/40" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <Card className="border-destructive/40 bg-destructive/5">
        <CardContent className="flex items-center gap-3 p-4 text-sm">
          <AlertTriangle className="size-4 shrink-0 text-destructive" aria-hidden />
          <div className="flex-1">
            <p className="font-medium text-destructive">法人资料读取失败</p>
            <p className="text-muted-foreground">{error instanceof Error ? error.message : '请稍后重试'}</p>
          </div>
          <Button variant="outline" size="sm" onClick={() => mutate()}>
            重试
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      {entities.length === 0 ? (
        <Card>
          <CardContent className="p-6 text-sm text-muted-foreground">暂无法人资料</CardContent>
        </Card>
      ) : null}
      {entities.map((entity) => (
        <Card
          key={entity.id}
          className={`rounded-lg border shadow-sm transition-shadow hover:shadow-md cursor-pointer ${selected === entity.id ? 'ring-2 ring-primary' : ''}`}
          onClick={() => setSelected(selected === entity.id ? null : entity.id)}
        >
          <CardContent className="flex items-start justify-between gap-3 p-4">
            <div className="flex items-start gap-3">
              <Building2 className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
              <div>
                <p className="font-medium text-foreground">{entity.legal_name}</p>
                <p className="font-mono text-xs text-muted-foreground">UEN: {entity.uen}</p>
                {entity.trading_name ? (
                  <p className="mt-0.5 text-xs text-foreground-soft">Trading: {entity.trading_name}</p>
                ) : null}
                <p className="mt-0.5 text-xs text-foreground-soft">
                  {entity.entity_type} · {entity.status}
                </p>
              </div>
            </div>
            <div className="flex flex-col items-end gap-2">
              {entity.gst_registered ? (
                <Badge variant="default" className="text-xs bg-success text-white gap-1">
                  <CheckCircle2 className="size-3" /> GST
                </Badge>
              ) : (
                <Badge variant="outline" className="text-xs gap-1">
                  <XCircle className="size-3" /> 未 GST
                </Badge>
              )}
              <Button size="icon" variant="ghost" className="size-7" aria-label="编辑" disabled>
                <Edit2 className="size-3.5" />
              </Button>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
