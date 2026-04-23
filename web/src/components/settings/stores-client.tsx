'use client';

import { useState } from 'react';
import { MapPin, Edit2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import type { StoreFixture } from '@/lib/fixtures/stores';

interface EntityOption {
  id: string;
  name: string;
  uen: string;
}

interface Props {
  stores: StoreFixture[];
  entities: EntityOption[];
}

export function StoresClient({ stores }: Props) {
  const [selected, setSelected] = useState<string | null>(null);

  return (
    <div className="space-y-3">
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
                <p className="font-medium text-foreground">{store.name}</p>
                <p className="text-sm text-foreground-soft">{store.address}</p>
                <p className="mt-1 font-mono text-xs text-muted-foreground">
                  {store.latitude.toFixed(4)}, {store.longitude.toFixed(4)}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="shrink-0 text-xs">
                {store.code}
              </Badge>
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
