'use client';

import { useState } from 'react';
import useSWR from 'swr';
import { AlertTriangle, Edit2, MapPin } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { apiFetch } from '@/lib/api/client';

interface EntityRow {
  id: string;
  legal_name: string;
  trading_name: string | null;
  uen: string;
}

interface StoreRow {
  id: string;
  entity_id: string;
  code: string;
  display_name: string;
  brand_name: string | null;
  service_category: string;
  address_line1: string;
  address_line2: string | null;
  postal_code: string;
  timezone: string;
  status: string;
}

interface StoresResponse {
  ok: true;
  entities: EntityRow[];
  stores: StoreRow[];
}

export function StoresClient() {
  const [selected, setSelected] = useState<string | null>(null);
  const { data, error, isLoading, mutate } = useSWR<StoresResponse>(
    '/api/settings/stores',
    () => apiFetch<StoresResponse>('/api/settings/stores')
  );
  const stores = data?.stores ?? [];

  if (isLoading) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 3 }).map((_, i) => (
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
            <p className="font-medium text-destructive">门店读取失败</p>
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
      {stores.length === 0 ? (
        <Card>
          <CardContent className="p-6 text-sm text-muted-foreground">暂无门店</CardContent>
        </Card>
      ) : null}
      {stores.map((store) => (
        <Card
          key={store.id}
          className={`rounded-lg border shadow-sm transition-shadow hover:shadow-md ${selected === store.id ? 'ring-2 ring-primary' : ''}`}
          onClick={() => setSelected(selected === store.id ? null : store.id)}
        >
          <CardContent className="flex items-start justify-between gap-3 p-4">
            <div className="flex items-start gap-3">
              <MapPin className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
              <div>
                <p className="font-medium text-foreground">{store.display_name}</p>
                <p className="text-sm text-foreground-soft">
                  {[store.address_line1, store.address_line2, store.postal_code].filter(Boolean).join(' · ')}
                </p>
                <p className="mt-1 font-mono text-xs text-muted-foreground">
                  {store.service_category} · {store.timezone ?? 'Asia/Singapore'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="shrink-0 text-xs">
                {store.code}
              </Badge>
              <Badge variant={store.status === 'active' ? 'default' : 'outline'} className="shrink-0 text-xs">
                {store.status === 'active' ? '启用' : '关闭'}
              </Badge>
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
