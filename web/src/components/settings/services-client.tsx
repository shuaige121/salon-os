'use client';

import useSWR from 'swr';
import { AlertTriangle, Edit2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table';
import { formatCents } from '@/lib/money';
import { apiFetch } from '@/lib/api/client';

interface ServiceRow {
  id: string;
  code: string | null;
  name: string;
  category_id: string | null;
  category_name: string | null;
  duration_minutes: number;
  base_price_cents: number;
  is_active: 0 | 1;
}

interface CatalogResponse {
  ok: true;
  services: ServiceRow[];
}

export function ServicesClient() {
  const { data, error, isLoading, mutate } = useSWR<CatalogResponse>(
    '/api/catalog',
    () => apiFetch<CatalogResponse>('/api/catalog')
  );
  const services = data?.services ?? [];

  if (isLoading) {
    return (
      <div className="rounded-lg border p-4">
        <div className="h-5 w-40 animate-pulse rounded bg-muted/60" />
        <div className="mt-4 space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-9 animate-pulse rounded bg-muted/40" />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <Card className="border-destructive/40 bg-destructive/5">
        <CardContent className="flex items-center gap-3 p-4 text-sm">
          <AlertTriangle className="size-4 shrink-0 text-destructive" aria-hidden />
          <div className="flex-1">
            <p className="font-medium text-destructive">服务项目读取失败</p>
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
    <div className="rounded-lg border overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>编码</TableHead>
            <TableHead>名称</TableHead>
            <TableHead>分类</TableHead>
            <TableHead className="text-right">单价</TableHead>
            <TableHead className="text-right">时长</TableHead>
            <TableHead>状态</TableHead>
            <TableHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {services.length === 0 ? (
            <TableRow>
              <TableCell colSpan={7} className="h-24 text-center text-muted-foreground">
                暂无服务项目
              </TableCell>
            </TableRow>
          ) : null}
          {services.map((svc) => (
            <TableRow key={svc.id} className={svc.is_active ? '' : 'opacity-50'}>
              <TableCell className="font-mono text-xs">{svc.code ?? svc.id}</TableCell>
              <TableCell>
                <div>
                  <p className="font-medium text-sm">{svc.name}</p>
                  <p className="text-xs text-muted-foreground">{svc.id}</p>
                </div>
              </TableCell>
              <TableCell>
                <Badge variant="outline" className="text-xs">
                  {svc.category_name ?? svc.category_id ?? '未分类'}
                </Badge>
              </TableCell>
              <TableCell className="text-right tabular-nums text-sm">
                {formatCents(svc.base_price_cents)}
              </TableCell>
              <TableCell className="text-right text-sm text-foreground-soft">
                {svc.duration_minutes}min
              </TableCell>
              <TableCell>
                {svc.is_active ? (
                  <Badge variant="default" className="bg-success/20 text-success text-xs">启用</Badge>
                ) : (
                  <Badge variant="outline" className="text-xs text-muted-foreground">停用</Badge>
                )}
              </TableCell>
              <TableCell>
                <div className="flex gap-1">
                  <Button
                    size="icon"
                    variant="ghost"
                    className="size-7"
                    disabled
                    aria-label="编辑"
                  >
                    <Edit2 className="size-3.5" />
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
