'use client';

import useSWR from 'swr';
import { AlertTriangle, Clock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { apiFetch } from '@/lib/api/client';

const DAY_LABELS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

interface StoreRow {
  id: string;
  display_name: string;
}

interface OpeningHourRow {
  id: string;
  store_id: string;
  weekday: number;
  open_time: string | null;
  close_time: string | null;
  is_closed: 0 | 1;
  effective_from: string;
  effective_to: string | null;
}

interface SettingsStoresResponse {
  ok: true;
  stores: StoreRow[];
  opening_hours: OpeningHourRow[];
}

export function OpeningHoursClient() {
  const { data, error, isLoading, mutate } = useSWR<SettingsStoresResponse>(
    '/api/settings/stores',
    () => apiFetch<SettingsStoresResponse>('/api/settings/stores')
  );
  const stores = data?.stores ?? [];
  const rows = data?.opening_hours ?? [];

  if (isLoading) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Card key={i} className="rounded-lg border shadow-sm">
            <CardContent className="p-4">
              <div className="h-5 w-40 animate-pulse rounded bg-muted/60" />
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
            <p className="font-medium text-destructive">营业时间读取失败</p>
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
    <div className="space-y-4">
      {stores.length === 0 ? (
        <Card>
          <CardContent className="p-6 text-sm text-muted-foreground">暂无门店营业时间</CardContent>
        </Card>
      ) : null}
      {stores.map((store) => {
        const storeRows = rows
          .filter((row) => row.store_id === store.id && row.effective_to === null)
          .sort((a, b) => a.weekday - b.weekday);
        return (
          <Card key={store.id} className="rounded-lg border shadow-sm">
            <CardContent className="p-4">
              <div className="mb-3 flex items-center gap-2">
                <Clock className="size-4 text-primary" aria-hidden />
                <p className="font-medium text-foreground">{store.display_name}</p>
              </div>
              {storeRows.length === 0 ? (
                <p className="text-sm text-muted-foreground">未设置营业时间</p>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {storeRows.map((row) => (
                    <div key={row.id} className="rounded-md border px-3 py-2 text-sm">
                      <span className="font-medium">{DAY_LABELS[row.weekday] ?? `周${row.weekday}`}</span>
                      <span className="ml-3 text-foreground-soft">
                        {row.is_closed ? '休息' : `${row.open_time ?? '--:--'} - ${row.close_time ?? '--:--'}`}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
