'use client';

import useSWR from 'swr';
import { AlertTriangle } from 'lucide-react';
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
import { formatBps } from '@/lib/money';
import { apiFetch } from '@/lib/api/client';

interface PaymentMethodRow {
  id: string;
  name: string;
  method_type: string;
  fee_bps: number;
  fixed_fee_cents: number;
  settlement_delay_days: number;
  is_active: 0 | 1;
  sort_order: number;
}

interface PaymentMethodsResponse {
  ok: true;
  rows: PaymentMethodRow[];
}

export function PaymentMethodsClient() {
  const { data, error, isLoading, mutate } = useSWR<PaymentMethodsResponse>(
    '/api/settings/payment-methods',
    () => apiFetch<PaymentMethodsResponse>('/api/settings/payment-methods')
  );
  const methods = data?.rows ?? [];

  if (isLoading) {
    return (
      <div className="rounded-lg border p-4">
        <div className="h-5 w-44 animate-pulse rounded bg-muted/60" />
        <div className="mt-4 space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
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
            <p className="font-medium text-destructive">付款方式读取失败</p>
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
            <TableHead>类型</TableHead>
            <TableHead className="text-right">MDR 费率</TableHead>
            <TableHead className="text-right">到账延迟</TableHead>
            <TableHead>状态</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {methods.length === 0 ? (
            <TableRow>
              <TableCell colSpan={6} className="h-24 text-center text-muted-foreground">
                暂无付款方式
              </TableCell>
            </TableRow>
          ) : null}
          {methods.map((m) => (
            <TableRow key={m.id} className={m.is_active ? '' : 'opacity-50'}>
              <TableCell className="font-mono text-xs">{m.id}</TableCell>
              <TableCell className="text-sm">{m.name}</TableCell>
              <TableCell className="text-sm text-foreground-soft">{m.method_type}</TableCell>
              <TableCell className="text-right tabular-nums text-sm">
                {m.fee_bps > 0 ? formatBps(m.fee_bps) : '—'}
              </TableCell>
              <TableCell className="text-right tabular-nums text-sm">
                {m.settlement_delay_days} 天
              </TableCell>
              <TableCell>
                {m.is_active ? (
                  <Badge variant="default" className="bg-success/20 text-success text-xs">启用</Badge>
                ) : (
                  <Badge variant="outline" className="text-xs text-muted-foreground">停用</Badge>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
