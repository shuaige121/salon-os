'use client';

import useSWR from 'swr';
import { AlertTriangle, Facebook, MessageCircle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { apiFetch } from '@/lib/api/client';

interface EntityRow {
  id: string;
  uen: string;
  legal_name: string;
  trading_name: string | null;
}

interface SettingsStoresResponse {
  ok: true;
  entities: EntityRow[];
}

export function BrandsClient() {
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
              <div className="h-5 w-44 animate-pulse rounded bg-muted/60" />
              <div className="mt-3 h-4 w-72 animate-pulse rounded bg-muted/40" />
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
            <p className="font-medium text-destructive">品牌资料读取失败</p>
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
          <CardContent className="p-6 text-sm text-muted-foreground">暂无品牌资料</CardContent>
        </Card>
      ) : null}
      {entities.map((entity) => (
        <Card key={entity.id} className="rounded-lg border shadow-sm">
          <CardContent className="p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-0.5">
                <p className="font-medium text-foreground">{entity.trading_name ?? entity.legal_name}</p>
                <p className="font-mono text-xs text-muted-foreground">{entity.uen}</p>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              <Badge variant="outline" className="gap-1.5 text-xs">
                <span className="text-muted-foreground">法人</span>
                {entity.legal_name}
              </Badge>
              <Badge variant="outline" className="text-xs text-muted-foreground gap-1.5">
                <Facebook className="size-3.5" /> Facebook 未接入
              </Badge>
              <Badge variant="outline" className="text-xs text-muted-foreground gap-1.5">
                <MessageCircle className="size-3.5" /> WhatsApp 未接入
              </Badge>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
