'use client';

import { useState } from 'react';
import { Building2, CheckCircle2, XCircle, Edit2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import type { EntityRow } from '@/lib/fixtures/settings';

interface Props {
  entities: EntityRow[];
}

export function EntitiesClient({ entities }: Props) {
  const [selected, setSelected] = useState<string | null>(null);

  return (
    <div className="space-y-3">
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
                <p className="font-medium text-foreground">{entity.name}</p>
                <p className="font-mono text-xs text-muted-foreground">UEN: {entity.uen}</p>
                {entity.gst_registered && entity.gst_effective_date && (
                  <p className="mt-0.5 text-xs text-foreground-soft">
                    GST 自 {entity.gst_effective_date}
                  </p>
                )}
                <p className="mt-0.5 text-xs text-foreground-soft">
                  财政年结月: {entity.fiscal_year_end_month} 月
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
              <Button size="icon" variant="ghost" className="size-7" aria-label="编辑">
                <Edit2 className="size-3.5" />
              </Button>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
