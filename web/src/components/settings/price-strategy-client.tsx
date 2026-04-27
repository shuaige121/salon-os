'use client';

import { useState } from 'react';
import { TrendingUp, ToggleLeft, ToggleRight } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { formatBps } from '@/lib/money';
import type { PriceStrategyRow } from '@/lib/fixtures/settings';

const APPLIES_LABELS: Record<PriceStrategyRow['applies_to'], string> = {
  all: '全部',
  member: '会员',
  walk_in: '散客'
};

interface Props {
  strategies: PriceStrategyRow[];
}

export function PriceStrategyClient({ strategies: initial }: Props) {
  const [strategies, setStrategies] = useState(initial);

  const toggle = (id: string) => {
    setStrategies((prev) =>
      prev.map((s) => (s.id === id ? { ...s, active: !s.active } : s))
    );
  };

  return (
    <div className="space-y-3">
      {strategies.map((s) => (
        <Card key={s.id} className={`rounded-lg border shadow-sm ${s.active ? '' : 'opacity-60'}`}>
          <CardContent className="flex items-center justify-between gap-3 p-4">
            <div className="flex items-start gap-3">
              <TrendingUp className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
              <div>
                <p className="font-medium text-foreground">{s.label}</p>
                <p className="text-sm text-foreground-soft">{s.description}</p>
                <div className="mt-1.5 flex gap-2">
                  <Badge variant="outline" className="text-xs">
                    {APPLIES_LABELS[s.applies_to]}
                  </Badge>
                  <Badge variant="outline" className="tabular-nums text-xs">
                    × {formatBps(s.multiplier_bps)}
                  </Badge>
                </div>
              </div>
            </div>
            <Button
              size="icon"
              variant="ghost"
              className="size-8"
              onClick={() => toggle(s.id)}
              aria-label={s.active ? '停用' : '启用'}
            >
              {s.active ? (
                <ToggleRight className="size-5 text-success" />
              ) : (
                <ToggleLeft className="size-5 text-muted-foreground" />
              )}
            </Button>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
