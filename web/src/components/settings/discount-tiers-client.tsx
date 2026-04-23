'use client';

import { useState } from 'react';
import { Percent, Edit2, Check, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatCents, formatBps } from '@/lib/money';
import type { DiscountTierRow } from '@/lib/fixtures/settings';

interface DraftState {
  label: string;
  min_spend_cents: number;
  discount_bps: number;
}

interface Props {
  tiers: DiscountTierRow[];
}

export function DiscountTiersClient({ tiers: initial }: Props) {
  const [tiers, setTiers] = useState(initial);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<DraftState>({ label: '', min_spend_cents: 0, discount_bps: 0 });

  const startEdit = (t: DiscountTierRow) => {
    setEditingId(t.id);
    setDraft({ label: t.label, min_spend_cents: t.min_spend_cents, discount_bps: t.discount_bps });
  };

  const save = (id: string) => {
    setTiers((prev) => prev.map((t) => (t.id === id ? { ...t, ...draft } : t)));
    setEditingId(null);
  };

  return (
    <div className="space-y-3">
      {tiers.map((tier) => {
        const isEditing = editingId === tier.id;
        return (
          <Card key={tier.id} className="rounded-lg border shadow-sm">
            <CardContent className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <Percent className="mt-0.5 size-4 shrink-0 text-primary" />
                  {isEditing ? (
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                      <div className="space-y-1">
                        <Label className="text-xs">级别名称</Label>
                        <Input
                          value={draft.label}
                          onChange={(e) => setDraft((d) => ({ ...d, label: e.target.value }))}
                          className="h-8 rounded-sm text-sm"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">最低消费 ($)</Label>
                        <Input
                          type="number"
                          value={draft.min_spend_cents / 100}
                          onChange={(e) =>
                            setDraft((d) => ({ ...d, min_spend_cents: Math.round(parseFloat(e.target.value) * 100) }))
                          }
                          className="h-8 rounded-sm text-sm"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">折扣 bps (500 = 5%)</Label>
                        <Input
                          type="number"
                          value={draft.discount_bps}
                          onChange={(e) =>
                            setDraft((d) => ({ ...d, discount_bps: parseInt(e.target.value, 10) || 0 }))
                          }
                          className="h-8 rounded-sm text-sm"
                        />
                      </div>
                    </div>
                  ) : (
                    <div>
                      <p className="font-medium">{tier.label}</p>
                      <div className="mt-1 flex gap-2">
                        <Badge variant="outline" className="text-xs">
                          消费 ≥ {formatCents(tier.min_spend_cents)}
                        </Badge>
                        <Badge variant="default" className="text-xs bg-primary/20 text-primary">
                          折扣 {formatBps(tier.discount_bps)}
                        </Badge>
                      </div>
                    </div>
                  )}
                </div>
                <div className="flex gap-1">
                  {isEditing ? (
                    <>
                      <Button size="icon" variant="ghost" className="size-7" onClick={() => save(tier.id)}>
                        <Check className="size-3.5 text-success" />
                      </Button>
                      <Button size="icon" variant="ghost" className="size-7" onClick={() => setEditingId(null)}>
                        <X className="size-3.5 text-destructive" />
                      </Button>
                    </>
                  ) : (
                    <Button size="icon" variant="ghost" className="size-7" onClick={() => startEdit(tier)}>
                      <Edit2 className="size-3.5" />
                    </Button>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
