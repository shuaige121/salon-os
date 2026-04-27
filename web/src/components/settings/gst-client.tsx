'use client';

/**
 * GST 时间线 UI — C6 §gst v2.
 *
 * Displays gst_history as a vertical timeline ordered by effective_from.
 * Current active row (effective_to = null) is highlighted.
 * Boss / finance can add a new row via inline form.
 */

import { useState } from 'react';
import { ShieldCheck, Plus, Check, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { GstHistoryRow } from '@/lib/fixtures/settings';

interface EntityOption {
  id: string;
  name: string;
}

interface Props {
  history: GstHistoryRow[];
  entities: EntityOption[];
}

function ratePct(bps: number): string {
  return `${(bps / 100).toFixed(0)}%`;
}

export function GstClient({ history: initial, entities }: Props) {
  const [history, setHistory] = useState(initial);
  const [showAdd, setShowAdd] = useState(false);
  const [draft, setDraft] = useState({
    entity_id: entities[0]?.id ?? '',
    rate_bps: 900,
    effective_from: '',
    note: ''
  });

  const addRow = () => {
    if (!draft.effective_from) return;
    const newRow: GstHistoryRow = {
      id: `gst_hist_${Date.now()}`,
      entity_id: draft.entity_id,
      rate_bps: draft.rate_bps,
      effective_from: draft.effective_from,
      effective_to: null,
      created_by: 'usr_boss_001',
      created_at: new Date().toISOString(),
      note: draft.note
    };
    // Close previous "current" row
    setHistory((prev) => [
      ...prev.map((r) =>
        r.entity_id === draft.entity_id && r.effective_to === null
          ? { ...r, effective_to: draft.effective_from }
          : r
      ),
      newRow
    ]);
    setShowAdd(false);
  };

  // Group by entity
  const grouped = entities.map((e) => ({
    entity: e,
    rows: history
      .filter((r) => r.entity_id === e.id)
      .sort((a, b) => b.effective_from.localeCompare(a.effective_from))
  }));

  return (
    <div className="space-y-6">
      {grouped.map(({ entity, rows }) => (
        rows.length > 0 && (
          <div key={entity.id}>
            <p className="mb-2 text-sm font-semibold text-foreground">{entity.name}</p>
            <div className="relative pl-5">
              {/* Timeline line */}
              <div className="absolute left-2 top-2 bottom-2 w-px bg-border" aria-hidden />
              <div className="space-y-3">
                {rows.map((row) => {
                  const isCurrent = row.effective_to === null;
                  return (
                    <div key={row.id} className="relative">
                      {/* Dot */}
                      <div
                        className={`absolute -left-[11px] top-3 size-2.5 rounded-full border-2 ${
                          isCurrent ? 'border-primary bg-primary' : 'border-border bg-background'
                        }`}
                        aria-hidden
                      />
                      <Card className={`rounded-lg border shadow-sm ${isCurrent ? 'ring-2 ring-primary/30' : ''}`}>
                        <CardContent className="flex items-start justify-between gap-3 p-3">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="tabular-nums text-2xl font-bold text-foreground">
                                {ratePct(row.rate_bps)}
                              </span>
                              {isCurrent && (
                                <Badge className="bg-primary/20 text-primary text-xs">当前</Badge>
                              )}
                            </div>
                            <p className="mt-0.5 text-xs text-foreground-soft">
                              自 {row.effective_from}
                              {row.effective_to && <> 至 {row.effective_to}</>}
                            </p>
                            {row.note && (
                              <p className="mt-0.5 text-xs text-muted-foreground">{row.note}</p>
                            )}
                          </div>
                          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                        </CardContent>
                      </Card>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )
      ))}

      {/* Add new rate row */}
      {showAdd ? (
        <Card className="rounded-lg border shadow-sm">
          <CardContent className="p-4 space-y-3">
            <p className="text-sm font-semibold">新增 GST 税率</p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="space-y-1">
                <Label className="text-xs">法人</Label>
                <select
                  value={draft.entity_id}
                  onChange={(e) => setDraft((d) => ({ ...d, entity_id: e.target.value }))}
                  className="h-8 w-full rounded-sm border border-border bg-background px-2 text-sm"
                >
                  {entities.map((e) => (
                    <option key={e.id} value={e.id}>{e.name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">税率 (bps)</Label>
                <Input
                  type="number"
                  value={draft.rate_bps}
                  onChange={(e) => setDraft((d) => ({ ...d, rate_bps: parseInt(e.target.value, 10) || 0 }))}
                  className="h-8 rounded-sm text-sm"
                  placeholder="900 = 9%"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">生效日期</Label>
                <Input
                  type="date"
                  value={draft.effective_from}
                  onChange={(e) => setDraft((d) => ({ ...d, effective_from: e.target.value }))}
                  className="h-8 rounded-sm text-sm"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">备注</Label>
                <Input
                  value={draft.note}
                  onChange={(e) => setDraft((d) => ({ ...d, note: e.target.value }))}
                  className="h-8 rounded-sm text-sm"
                  placeholder="可选"
                />
              </div>
            </div>
            <div className="flex gap-2">
              <Button size="sm" className="h-7 gap-1 text-xs" onClick={addRow}>
                <Check className="size-3.5" /> 确认
              </Button>
              <Button size="sm" variant="outline" className="h-7 gap-1 text-xs" onClick={() => setShowAdd(false)}>
                <X className="size-3.5" /> 取消
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Button variant="outline" size="sm" className="gap-2" onClick={() => setShowAdd(true)}>
          <Plus className="size-4" /> 新增税率
        </Button>
      )}
    </div>
  );
}
