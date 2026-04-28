'use client';

import useSWR from 'swr';
import { AlertTriangle, ShieldCheck } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { apiFetch } from '@/lib/api/client';

interface EntityRow {
  id: string;
  uen: string;
  legal_name: string;
  trading_name: string | null;
  gst_registered: 0 | 1;
  gst_number: string | null;
}

interface SettingsStoresResponse {
  ok: true;
  entities: EntityRow[];
}

export function GstClient() {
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
              <div className="h-5 w-40 animate-pulse rounded bg-muted/60" />
              <div className="mt-3 h-4 w-64 animate-pulse rounded bg-muted/40" />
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
            <p className="font-medium text-destructive">GST 设置读取失败</p>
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
          <CardContent className="p-6 text-sm text-muted-foreground">暂无 GST 法人资料</CardContent>
        </Card>
      ) : null}
      {entities.map((entity) => (
        <Card key={entity.id} className="rounded-lg border shadow-sm">
          <CardContent className="flex items-start justify-between gap-3 p-4">
            <div>
              <p className="font-medium text-foreground">{entity.trading_name ?? entity.legal_name}</p>
              <p className="mt-0.5 font-mono text-xs text-muted-foreground">UEN: {entity.uen}</p>
              <p className="mt-1 text-xs text-foreground-soft">
                GST No: {entity.gst_number || '未设置'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-muted-foreground" aria-hidden />
              {entity.gst_registered ? (
                <Badge className="bg-primary/20 text-primary text-xs">已登记</Badge>
              ) : (
                <Badge variant="outline" className="text-xs text-muted-foreground">未登记</Badge>
              )}
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
