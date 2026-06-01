'use client';

import { toast } from 'sonner';
import { Edit2, ToggleLeft, ToggleRight } from 'lucide-react';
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
import { formatCents } from '@/lib/money';
import type { ServiceRow } from '@/lib/fixtures/settings';

const CATEGORY_LABELS: Record<ServiceRow['category'], string> = {
  haircut: '剪发',
  color: '染发',
  perm: '烫发',
  spa: 'SPA',
  nail: '美甲',
  other: '其他'
};

interface Props {
  services: ServiceRow[];
}

export function ServicesClient({ services }: Props) {
  // P1-5: catalog service writes go through an insert-only
  // `POST /api/catalog/services` (no toggle/PATCH), and this table is
  // fixture-fed in the canonical demo tree — a real toggle can't persist
  // cleanly here. Surface "backend pending" rather than a local-only fake.
  const toggle = () => {
    toast.warning('后端待建：服务启停暂不能保存');
  };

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
          {services.map((svc) => (
            <TableRow key={svc.id} className={svc.active ? '' : 'opacity-50'}>
              <TableCell className="font-mono text-xs">{svc.code}</TableCell>
              <TableCell>
                <div>
                  <p className="font-medium text-sm">{svc.name_zh}</p>
                  <p className="text-xs text-muted-foreground">{svc.name_en}</p>
                </div>
              </TableCell>
              <TableCell>
                <Badge variant="outline" className="text-xs">
                  {CATEGORY_LABELS[svc.category]}
                </Badge>
              </TableCell>
              <TableCell className="text-right tabular-nums text-sm">
                {formatCents(svc.unit_price_cents)}
              </TableCell>
              <TableCell className="text-right text-sm text-foreground-soft">
                {svc.duration_min}min
              </TableCell>
              <TableCell>
                {svc.active ? (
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
                    onClick={() => toggle()}
                    aria-label={svc.active ? '停用' : '启用'}
                  >
                    {svc.active ? (
                      <ToggleRight className="size-4 text-success" />
                    ) : (
                      <ToggleLeft className="size-4 text-muted-foreground" />
                    )}
                  </Button>
                  <Button size="icon" variant="ghost" className="size-7">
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
