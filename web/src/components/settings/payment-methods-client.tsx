'use client';

import { toast } from 'sonner';
import { ToggleLeft, ToggleRight } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table';
import { formatBps } from '@/lib/money';
import type { PaymentMethodRow } from '@/lib/fixtures/settings';

interface Props {
  methods: PaymentMethodRow[];
}

export function PaymentMethodsClient({ methods }: Props) {
  // P1-5: backend exposes only an insert-only `POST /api/settings/payment-methods`
  // (no toggle/PATCH path), and this view is fixture-fed in the canonical demo
  // tree, so a real toggle here can't persist cleanly. Surface "backend pending"
  // instead of faking a local-only success.
  const toggle = () => {
    toast.warning('后端待建：支付方式启停暂不能保存');
  };

  return (
    <div className="rounded-lg border overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>编码</TableHead>
            <TableHead>名称（中）</TableHead>
            <TableHead>名称（英）</TableHead>
            <TableHead className="text-right">MDR 费率</TableHead>
            <TableHead>状态</TableHead>
            <TableHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {methods.map((m) => (
            <TableRow key={m.id} className={m.active ? '' : 'opacity-50'}>
              <TableCell className="font-mono text-xs">{m.code}</TableCell>
              <TableCell className="text-sm">{m.name_zh}</TableCell>
              <TableCell className="text-sm text-foreground-soft">{m.name_en}</TableCell>
              <TableCell className="text-right tabular-nums text-sm">
                {m.mdr_bps > 0 ? formatBps(m.mdr_bps) : '—'}
              </TableCell>
              <TableCell>
                {m.active ? (
                  <Badge variant="default" className="bg-success/20 text-success text-xs">启用</Badge>
                ) : (
                  <Badge variant="outline" className="text-xs text-muted-foreground">停用</Badge>
                )}
              </TableCell>
              <TableCell>
                <Button
                  size="icon"
                  variant="ghost"
                  className="size-7"
                  onClick={() => toggle()}
                  aria-label={m.active ? '停用' : '启用'}
                >
                  {m.active ? (
                    <ToggleRight className="size-4 text-success" />
                  ) : (
                    <ToggleLeft className="size-4 text-muted-foreground" />
                  )}
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
